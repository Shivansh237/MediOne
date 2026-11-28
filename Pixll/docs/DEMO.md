# Demo script (about 5 minutes)

**Before you start**

- Open the Render URL a minute early so the server is awake.
- Lakshmi's demo data refreshes itself the first time the server starts each day. To reset it mid-rehearsal, run `npm run seed` from your laptop with `DATABASE_URL` set to the Render database's External URL.
- Phone: APK installed, signed in once as Lakshmi with fingerprint unlock on, notifications allowed, volume up.
- Laptop: browser on the login page, a second tab signed in as Arjun (caregiver).
- Have a printed or on-screen sample prescription ready (synthetic, not a real patient's).
- Backup: a screen recording of the whole flow, in case the Wi-Fi or Gemini has a bad moment.

## 1. The problem (30 s)

"Lakshmi is 68 with diabetes and blood pressure. Four medicines, five times a day. She forgets the afternoon one, can't read the prescription, and her son worries from Bengaluru. Most reminder apps are built for 30-year-olds. MediOne is built for her."

## 2. Native app basics (60 s), on the phone

1. Open the app. **Fingerprint** unlocks it (biometric login).
2. Today screen: big text, "4 of 5 taken", the next medicine with **I took it**. Tap it, and an Undo bar appears.
3. Turn on **airplane mode** and move between screens: they still load from the offline cache, with a banner saying you are offline and when the data was saved. Mark a dose: it updates straight away and syncs when you reconnect.
4. Profile → **Send a test reminder**. Lock the phone. The notification arrives in ~10 seconds, with no medicine name on the lock screen. Show the **I took it / Remind me in 10 min** buttons.
5. Flip dark/light, and switch text size to Extra large.

## 3. The AI assistant with approval (2 min), the main moment

1. Assistant → tap the **mic**, say: *"Make my medicines simpler, I keep forgetting the afternoon one."*
2. The reply explains in plain words. Below it, the **draft card**:
   - every medicine with suggested times, and **why** ("Matched to your breakfast at 8:00"),
   - the words it was based on ("Source: Twice daily after breakfast and dinner"),
   - a **question for your pharmacist**: "This moves Amlodipine by 6.5 hours…".
3. Say: "Nothing has changed yet. The AI can't write to her medicines." Edit one time, untick one medicine.
4. Tap **Approve and set reminders**. Go to Medicines: the new times are there, and the phone reminders were rescheduled.
5. Type: *"I have a cold and fever, I want to add Honeytus cough syrup."* The answer shows **What I understood**, **What may help**, **See a doctor if** (in red), plus an **Add to your medicines?** card. Choose a time and tap Add.
6. (If time) Send a **prescription photo**. It lists each medicine with how sure it is and asks about anything it couldn't read.

## 4. Family view (30 s), on the laptop

Switch to Arjun's tab: Lakshmi's progress today, 91% this week, the Metformin refill alert, and a **Call** button. "He can see. She stays in charge."

If there's time, show how family gets linked: on the phone, Profile → Family → **Get a code for family**. On the laptop, sign up a new family account, choose *Helping a family member*, type the code, and Lakshmi appears.

## 5. Close (30 s)

"Hybrid app, all five native features, voice, an AI that explains itself and asks first, a real backend with tests, live on web and Android. Architecture and the security, performance and scale answers are in the repo."

---

# Questions judges may ask

**Why not let the AI just set the schedule?**
A wrong time with insulin or blood thinners can hurt someone. The AI is good at reading and explaining, not at being accountable. So it drafts, code suggests the times from her routine, safety checks raise questions, and a person approves. The approve endpoint is the only write path, and it is enforced on the server, not just hidden in the UI.

**How do you stop the AI making things up?**
It returns schema-checked JSON. Each medicine carries the exact source text and a confidence level. Anything unclear goes into "missing information" and gets asked back. It never picks clock times itself.

**What happens with no internet?**
Screens come from the IndexedDB cache. Dose taps are queued with idempotency keys and synced later. Reminders are scheduled on the phone, so they ring anyway.

**How is data protected?**
httpOnly cookie on web, token in the Android Keystore behind a fingerprint, bcrypt passwords, sign-out everywhere, rate limits, zod validation, strict CSP, an audit trail. Gemini never sees her name or phone. See [ARCHITECTURE.md](ARCHITECTURE.md#security).

**Will it scale?**
The API is stateless, so add instances. Doses are generated only for days that are opened. Reminders run on phones, not a server cron. Postgres is indexed per elder and can be partitioned by month. The AI sits behind its own rate limit. See [ARCHITECTURE.md](ARCHITECTURE.md#scalability).

**Why Postgres and plain SQL instead of an ORM?**
The data is relational (people, medicines, schedules, doses), and we needed exact control over things like "insert today's doses unless they exist" and row locks when logging a dose. Plain SQL keeps that short and visible.

**What would you build next?**
Push alerts to family through FCM when a dose is missed, a pharmacist-reviewed interaction database, refill ordering, iOS, and more Indian languages for voice.
