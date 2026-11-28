# MediOne architecture

## The pieces

| Piece | What it does |
| --- | --- |
| React app (`web/FRONTEND`) | All screens. The same build runs in the browser and inside the Android WebView. |
| Capacitor shell (`web/android`) | Gives the web app native powers: local notifications, fingerprint + Keystore, speech recognition, text-to-speech. |
| Express API (`web/BACKEND`) | Auth, medicines, doses, history, caregiver view, AI drafts. Also serves the built web app in production. |
| PostgreSQL | Source of truth. Plain SQL in `src/db/schema.sql`, applied with `npm run db:setup` (safe to re-run). |
| Gemini | Reads prescriptions and questions and returns structured JSON. It has no database access and no write path. |

```mermaid
flowchart TB
  subgraph Client
    UI["Screens<br/>Today · Medicines · History · Assistant · Profile · Family"]
    RQ["TanStack Query<br/>server state + optimistic updates"]
    OFF["offline.js<br/>IndexedDB cache + action queue"]
    NAT["native/*<br/>notifications · biometric · speech"]
  end
  subgraph API["Express 5"]
    MW["helmet · CORS · origin check · rate limits · zod validation"]
    AUTH["requireAuth + requireElderAccess"]
    SVC["services<br/>medication · dose · draft · assistant · audit"]
    LIB["lib<br/>time zones · time suggester · safety checks"]
  end
  PG[("PostgreSQL")]
  GEM["Gemini"]
  UI --> RQ --> MW --> AUTH --> SVC --> PG
  RQ <--> OFF
  UI <--> NAT
  SVC --> LIB
  SVC --> GEM
```

## Data model

| Table | Holds |
| --- | --- |
| `users` | Elders and caregivers. Routine (wake, meals, bed) and settings as JSONB. `session_version` lets us sign a user out everywhere. |
| `care_relationships` | Which caregiver can see which elder. |
| `care_invites` | One-time family codes: a hash of the code, who made it, when it expires, who used it. |
| `medications` | Name, strength, form, dose, food rule, instructions, stock, refill threshold, status (active, paused, finished, archived), and where it came from (`manual` or `ai_draft`). |
| `schedule_rules` | Times of day, days of the week, start and end date, reminders on/off, and `effective_from`. |
| `dose_instances` | One row per scheduled dose: local date and time, UTC time, status (pending, taken, skipped, missed), when and how it was logged. Unique on `(medication_id, scheduled_for_utc)`. |
| `ai_schedule_drafts` | What the AI proposed, the evidence, warnings, missing info, status (pending, approved, discarded, expired). Expires after 24 hours. |
| `audit_events` | Who changed what and when. Every create, edit, dose log, refill and approval. |

### How doses appear

Doses are not created months ahead. When a day is opened, `ensureDosesForDate` builds that day's rows from the active schedules in one `INSERT … ON CONFLICT DO NOTHING`. Times are worked out in the elder's own time zone (default Asia/Kolkata) and stored in UTC too, so reminders and history stay right if the phone travels.

- A dose still pending 60 minutes after its time becomes **missed**.
- Editing a schedule sets `effective_from = now()`, clears future pending doses, and never marks earlier times as missed. Changing Amlodipine from 2 PM to 8 PM at 5 PM will not create a fake "missed" for 2 PM.
- Marking a dose taken lowers the stock by the dose amount. Undo puts it back.
- You can't mark a dose taken more than 12 hours early.

## Signing in

| | Web | Android app |
| --- | --- | --- |
| Session | httpOnly, `SameSite=Lax`, `Secure` cookie, 8 hours | JWT in the `Authorization` header, 30 days |
| Where it lives | Browser cookie jar (JavaScript can't read it) | Android Keystore, behind the fingerprint |
| CSRF | `Origin` must be on the allow list for cookie requests | Not needed: no cookies are sent |

The app tells the server it is native with `X-Client-Platform: native` at login. Passwords are hashed with bcrypt (cost 12). Logging out bumps `session_version`, which kills every existing token for that user, including the ones on other devices.

Caregivers can only see elders linked to them in `care_relationships`. That check runs on every `/api/elders/:elderId/*` request (`requireElderAccess`), not just in the UI.

**Linking family.** The elder taps *Get a code for family* in Profile and reads or shares a 6-character code (no 0/O or 1/I, so it's easy to say over the phone). The family member types it under *Family*. Codes work once, expire after 24 hours, and only their SHA-256 hash is stored. Guessing is capped at 5 tries per 15 minutes per account. The elder can remove anyone at any time, and the caregiver can only view, never edit.

## The AI approval flow

The core rule: **the AI suggests, the person decides, and only plain code writes to the database.**

```mermaid
sequenceDiagram
  actor L as Lakshmi
  participant App
  participant API as Express
  participant G as Gemini
  participant DB as Postgres

  L->>App: "Make a simple schedule" (typed, spoken or photo)
  App->>API: POST /assistant/chat
  API->>DB: read routine + active medicines
  API->>G: question + photo + context (no name, phone or email)
  G-->>API: JSON: reply, medicines, proposed entries, evidence, warnings
  API->>API: suggest times from routine (code, not AI)
  API->>API: safety checks → questions for the pharmacist
  API->>DB: INSERT ai_schedule_drafts (status PENDING)
  API-->>App: reply + draft
  App-->>L: Draft card: times, "why", source text, questions
  L->>App: edits a time, unticks one, taps Approve
  App->>API: POST /drafts/:id/approve (final entries)
  API->>API: re-validate + re-run safety checks
  API->>DB: one transaction: update/create medicines, mark draft APPROVED, audit
  API-->>App: done
  App->>App: reschedule phone reminders
```

Details that matter:

- **Gemini never picks clock times.** It reports what the prescription says ("after breakfast and dinner"). `schedule-suggest.js` maps that to the user's own routine (breakfast 08:00 → 08:30) and says why. If the text has no timing words, no time is suggested and the user must choose.
- **Existing medicines are protected.** If a draft entry matches a saved medicine, approval can only change its times, food rule and instructions. Dose and strength stay as saved.
- **The approve endpoint is the only write path.** Drafts expire after 24 hours (410), and an approved or discarded draft can't be approved again (409).
- **Safety checks never say "safe".** They raise questions only: food rules that clash at one time, more than four tablets at once, the same medicine twice, a time moved by more than four hours, missing instructions, or text the AI marked as hard to read. Urgent warnings from Gemini (chest pain, overdose) are shown in red with "call a doctor".
- **Every answer has the same shape.** The server asks for a short *Summary*, *What may help* (simple self-care, never doses) and *See a doctor if* (warning signs, with urgent ones flagged in red), and the app shows them under those headings. If someone names a medicine they want to add, it comes back as an "Add to your medicines?" draft card, even when the model forgets to propose it, but only for medicines not already saved. Nothing is added until they choose a time and tap Add.
- **Every approval is audited** with who approved it and which draft it came from.

## Offline

- Every successful GET is stored in IndexedDB. With no internet, screens show the saved copy and a banner says so.
- Tapping **I took it** offline updates the screen at once and puts the action in a queue. The queue syncs on reconnect via `POST /doses/sync`. Each action carries an idempotency key, so a retry never logs the same dose twice.
- Reminders are local notifications scheduled 48 hours ahead (plus a gentle follow-up 30 minutes later if the dose is still open), so they work in airplane mode.

## Security

| Risk | What we did |
| --- | --- |
| Stolen session | httpOnly cookie on web; Keystore + fingerprint on Android; server-side sign-out everywhere through `session_version`. |
| CSRF | `SameSite=Lax` plus an `Origin` allow list for every state-changing cookie request. |
| Brute force | 10 login attempts per 15 minutes per IP; 10 sign-ups per hour; 20 AI requests per minute per user. |
| Seeing someone else's data | Every elder route checks ownership or a caregiver link on the server. UUIDs are validated. Links only come from a one-time code the elder chose to share. Caregivers are read-only, enforced on the server for every change. |
| Losing health history | Medicines are never hard-deleted once a dose is recorded. "Remove" archives them; "Delete" exists only for entries made by mistake with no recorded doses, and is audited. |
| Bad input | zod validation on every body and query; JSON bodies capped at 64 KB; photos capped at 5 MB, JPEG/PNG/WebP only, with magic-byte checks; photos are kept in memory and never written to disk. |
| AI going rogue | No tools, no DB access. Its output is schema-checked, then becomes a draft that needs a human tap. App context is sent as reference data, not as instructions. |
| Privacy | Gemini gets the routine and medicine list, never the name, phone, email or emergency contact. Lock-screen reminders say "Time for your medicine", not the drug name. |
| Headers | helmet with a strict Content Security Policy, HSTS in production. |
| Secrets | `.env` files are gitignored; `.env.example` holds placeholders only. Demo passwords come from env, not code. |
| Accountability | `audit_events` records every change with actor and time. |

What we'd add before real patients: encryption at rest for health fields (or a provider that does it, like Neon/RDS), refresh-token rotation, a pharmacist-reviewed interaction database instead of question-only checks, and an external security review.

## Performance

- **Small first load.** Today loads first; Medicines, History, Assistant, Profile and Family are split out and load when opened (about 112 KB gzipped for the main bundle).
- **Fast screens.** One `/dashboard` call returns progress, next dose, timeline, refill alerts, 7-day adherence and pending drafts. The data is cached, so reopening a screen shows the previous data straight away and refreshes it in the background (15-second stale time).
- **Optimistic taps.** "I took it" updates instantly; the network catches up.
- **Lean queries.** Indexes on `(elder_id, local_date)`, `(elder_id, status)` and draft status. Day generation is a single set-based insert. Stock changes and dose logging run in one transaction with `SELECT … FOR UPDATE`.
- **AI cost and latency.** Only the last 8 turns of chat are sent. The time suggester and safety checks are plain code, so they don't wait on the model. When Gemini is overloaded (503) or rate limited (429), the server waits and retries twice (1.5 s, then 4 s) before showing a calm "busy, try again" message. Medicines, doses and reminders never depend on the AI, so they keep working.

## Scalability

- **Stateless API.** Sessions are signed tokens, and nothing is kept in memory between requests, so we can run as many API copies as we need behind a load balancer.
- **Work grows per elder, not overall.** Doses are generated lazily per elder per day, so a million users who don't open the app cost nothing.
- **Postgres goes a long way.** Connection pooling (`DATABASE_POOL_MAX`), indexed lookups by elder, and read replicas for history and caregiver views when needed. `dose_instances` can be partitioned by month once it gets large.
- **Reminders scale for free.** They are scheduled on each phone, not by a server cron, so a busy 8 AM doesn't hit the backend.
- **AI is isolated.** It sits behind its own rate limit, and could move to a queue (with a fallback model) without touching the rest of the API.
- **Next steps at scale:** Redis-backed rate limits shared across instances, FCM push for caregiver alerts, background jobs for missed-dose notifications, and per-region deploys for data residency.

## Known limits (honest list)

- Android only for the native build (iOS would need a Mac and the same Capacitor plugins).
- The safety checks are simple rules, not a drug-interaction database.
- On Render's free plan the server sleeps after 15 minutes idle and takes about a minute to wake.
