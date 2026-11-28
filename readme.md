# MediOne

**A medicine companion for older adults: the right medicine, at the right time, and an AI helper that never changes anything without asking.**

Built by **Team Pixll** for the Microland Hackathon, Scenario 2: *Medicine Companion for Elderly (Adherence + Safety)*.

Lakshmi is 68 and takes four medicines a day. She forgets the afternoon tablet, her son Arjun worries from another city, and the prescription is hard to read. MediOne gives her one clear screen for today, a reminder that works without internet, and an assistant she can speak to in English or Hindi. The assistant can explain a prescription and suggest a simpler routine, but it only ever makes a **draft**. Lakshmi sees why each time was picked, edits it if she wants, and nothing changes until she taps **Approve**.

---

## What it does

| Challenge requirement | How MediOne covers it |
| --- | --- |
| Hybrid app (native shell + WebView) | One React app. On Android it runs inside Capacitor 8; on the web it is served by the same Express server. |
| User profile | Name, phone, emergency contact, daily routine (wake, meals, bed), voice language. |
| Light / dark theme | Follows the phone by default, or pick Light/Dark. Three text sizes (Normal, Large, Extra large). |
| Biometric login | After the first sign-in the session token is kept in the Android Keystore. Next time, a fingerprint unlocks the app. |
| Offline cache | Every screen is cached in IndexedDB. Marking a dose offline is queued and synced when the phone is back online, with no duplicates (idempotency keys). |
| Push notifications | Dose reminders are scheduled on the phone itself, so they ring with no internet. The lock screen never shows medicine names. Buttons on the reminder: **I took it** / **Remind me in 10 min**. |
| Agentic AI with "why" + user approval | Gemini reads a prescription photo or a question and returns a proposal. The server turns it into a draft with suggested times from the user's routine, the evidence it used, and safety questions. Only `POST /drafts/:id/approve` (after the user taps Approve) writes anything. |
| Voice input on mobile | Tap the mic and speak. Uses Android speech recognition in the app, the Web Speech API in Chrome. Replies can be read aloud. |
| Backend + database | Node 22, Express 5, PostgreSQL 16 with plain SQL. 54 API tests. |
| Live demo on mobile and web | One Render deploy serves the web app and the API the APK talks to. |

Also in the box: refill alerts with days left, adherence history (7 and 30 days), missed-dose detection, an audit trail of every change, and a **family view**. Lakshmi taps *Get a code for family*, her son types the 6-character code, and he can follow her day (taken, missed, running low) without being able to change anything. She can remove him at any time.

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Android app (Capacitor 8)"]
    WV["React 19 app in a WebView"]
    NP["Native plugins<br/>reminders · fingerprint · speech · read aloud"]
    IDB[("IndexedDB<br/>cached screens + offline queue")]
  end
  Browser["Web browser<br/>(same React app)"]
  subgraph Server["Node 22 + Express 5 on Render"]
    API["REST API /api/*"]
    RULES["Time suggester + safety checks<br/>(plain code, no AI)"]
    ASSIST["Assistant service"]
  end
  DB[("PostgreSQL 16")]
  GEM["Google Gemini<br/>gemini-3.5-flash-lite"]

  WV <--> NP
  WV <--> IDB
  WV -- "HTTPS + Bearer token" --> API
  Browser -- "HTTPS + httpOnly cookie" --> API
  API --> DB
  API --> ASSIST
  ASSIST --> RULES
  ASSIST -- "routine + medicines only<br/>no name, phone or email" --> GEM
```

The AI never writes to the medicines table. It writes a pending row in `ai_schedule_drafts`. The user reviews it, and the approve endpoint applies it inside one transaction. More detail, including the security, performance and scalability answers, is in [docs/ARCHITECTURE.md](Pixll/docs/ARCHITECTURE.md).

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, Vite 8, React Router 7, TanStack Query 5, react-hook-form + zod, SCSS, Lucide icons, idb-keyval |
| Mobile shell | Capacitor 8 (Android): local notifications, native biometric, speech recognition, text-to-speech |
| Backend | Node 22, Express 5, pg (node-postgres), zod, jsonwebtoken, bcryptjs, helmet, express-rate-limit, multer, dayjs |
| AI | `@google/genai` with structured JSON output. Gemini 3.5 Flash-Lite by default (fast, reads photos, less crowded); any Gemini model via `GEMINI_MODEL` |
| Database | PostgreSQL 16 |
| Tests | Vitest + Supertest against a real Postgres |
| Hosting | Render (one web service + Postgres), or Neon for the database |

## Run it on your laptop (Windows)

You need **Node 22+**, **Git**, and a PostgreSQL database. The easiest database is a free one from [Neon](https://neon.tech) (copy its connection string). A local PostgreSQL install works too.

```cmd
git clone https://github.com/Shivansh237/MediOne.git
cd MediOne\Pixll\web\BACKEND
npm install
copy .env.example .env
notepad .env
```

In `.env` set `DATABASE_URL`, a long random `JWT_SECRET`, your `GEMINI_API_KEY`, and two demo passwords (8+ characters). Then:

```cmd
npm run db:setup
npm run seed
npm run dev
```

In a second terminal:

```cmd
cd MediOne\Pixll\web\FRONTEND
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` to the backend on port 3001.

### Demo accounts (created by `npm run seed`)

| Who | Email | Password |
| --- | --- | --- |
| Lakshmi Rao (elder) | `elder@medione.demo` | whatever you set as `DEMO_ELDER_PASSWORD` |
| Arjun Rao (her son, caregiver) | `caregiver@medione.demo` | whatever you set as `DEMO_CAREGIVER_PASSWORD` |

Lakshmi has four medicines (Telmisartan, Glimepiride, Metformin, Amlodipine), two weeks of history with a few slips, and Metformin is running low, so the refill alert shows up. Run `npm run seed` again any time to reset the demo.

### Tests

```cmd
cd Pixll\web\BACKEND
npm test
```

The tests need a database called `medione_test` (or set `TEST_DATABASE_URL`). They cover sign-in and sessions, caregiver access rules, medicines, dose logging and offline sync, missed doses, and the full AI draft → approve flow with Gemini mocked.

## Get the Android app

**Easiest, no Android Studio needed:** GitHub builds the APK on every push to `main` that touches the app.

1. Open the repo's **Actions** tab, then **Android APK**, then the latest green run.
2. Under **Artifacts**, download **MediOne-android** and unzip it to get `MediOne.apk`.
3. Send it to an Android phone (Android 8 or newer) and tap it to install. Allow installing from that app when Android asks.

To build it again without changing code: **Actions → Android APK → Run workflow**.

### Build it yourself in Android Studio

1. Deploy the backend first (below). The phone needs an `https://` address.
2. Create `Pixll/web/FRONTEND/.env` with `VITE_API_URL=https://your-app.onrender.com`.
3. Build and copy into the Android project:

   ```cmd
   cd Pixll\web\FRONTEND
   npm run build
   npx cap sync android
   npx cap open android
   ```

4. In Android Studio, press **Run** with a phone plugged in (USB debugging on), or use **Build → Build APK(s)**.

On first use the app asks for notifications and microphone. To try reminders quickly: Profile → Reminders → **Send a test reminder** (arrives in about 10 seconds).

## Deploy (Render)

`render.yaml` sets up one web service and one Postgres database.

1. On Render, choose **New → Blueprint** and pick this repo.
2. Fill in `GEMINI_API_KEY`, `DEMO_ELDER_PASSWORD` and `DEMO_CAREGIVER_PASSWORD` when asked. For one-tap **Try as Lakshmi / Arjun** buttons on the sign-in page, also set `VITE_DEMO_ELDER_PASSWORD` and `VITE_DEMO_CAREGIVER_PASSWORD` to the same two passwords (leave them empty to hide the buttons).
3. That's it. On every start the server sets up the tables and, if the demo data is missing or from an earlier day, recreates Lakshmi and Arjun with two weeks of history ending today. To reset it by hand, run `npm run seed` from your laptop with `DATABASE_URL` set to the database's **External** connection string.

The free web service sleeps after 15 minutes. Open the site a minute before you demo.

## Project layout

```
Pixll/                 our team folder
  web/
    FRONTEND/          React app (also the Capacitor web layer)
      src/pages/       Today, Medicines, History, Assistant, Profile, Caregiver
      src/services/    API client, offline queue, native plugin helpers
      capacitor.config.json
    BACKEND/
      src/routes/      auth, elder, caregiver, ai
      src/services/    medicines, doses, drafts, assistant, family, audit
      src/lib/         db, time zones, time suggester, safety checks
      src/db/          schema.sql, setup, seed
      tests/
    android/           Capacitor Android project
  docs/
    ARCHITECTURE.md    design, AI approval flow, security, performance, scale
    API.md             every endpoint
    DEMO.md            5-minute demo script and likely judge questions
render.yaml            Render blueprint (root directory: Pixll)
```

## Team Pixll

- Shivansh
- Abhinav Saha
- Pushkal Malviya
- Punit Kejriwal
- Chinmay Parashar

## Safety, plainly

MediOne is an organiser, not a doctor. It never says a combination is safe. The safety checks only raise questions to take to a pharmacist: two medicines with different food rules at the same time, more than four tablets at once, the same medicine twice, or a time moved by more than four hours. Emergencies and side effects always point to a doctor. All demo data is synthetic.
