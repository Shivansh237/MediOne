# MediOne API

Base path: `/api`. JSON in and out unless noted. Times are `HH:mm` in the elder's time zone; timestamps are ISO 8601.

**Auth.** The web app uses an httpOnly session cookie (`token`). The Android app sends `Authorization: Bearer <token>` (it gets the token by logging in with the header `X-Client-Platform: native`).

**Errors** look like this, with the right HTTP status:

```json
{ "message": "This dose is not due yet.", "error": { "code": "TOO_EARLY", "message": "This dose is not due yet." } }
```

Common codes: `VALIDATION_ERROR` (400, with `details`), `INVALID_CREDENTIALS` and `UNAUTHORIZED` / `SESSION_EXPIRED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `EMAIL_TAKEN` and `DRAFT_CLOSED` (409), `DRAFT_EXPIRED` (410), `RATE_LIMITED` (429), `AI_UNAVAILABLE` (503 when Gemini stays busy after retries, 502 for other model errors).

## Health

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health`, `/api/health` | Server is up. |
| GET | `/ready` | Server can reach the database. |

## Auth: `/api/auth`

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/login` | `{ email, password }` | `{ role, user }` and the cookie. Native clients also get `token` (30 days). 10 tries / 15 min. |
| POST | `/register` | `{ displayName, email, password, timezone?, role? }` | `201 { role, user }`. `role` is `ELDER` (default) or `CAREGIVER`. |
| POST | `/logout` | — | Signs out on every device (bumps the session version). |
| GET | `/me` | — | The signed-in user. |
| PATCH | `/me` | Any of `displayName`, `phone`, `emergencyContactName`, `emergencyContactPhone`, `timezone`, `routine { wake, breakfast, lunch, dinner, bed }`, `settings { theme, textSize, reminders, voiceLanguage, biometricLock, caregiverLock }` | The updated user. Settings are merged, not replaced. |

## Elder data: `/api/elders/:elderId`

The elder can call all of these. A linked caregiver can call the GET ones only: any change from a caregiver gets 403. Everyone else gets 403.

### Today

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/dashboard` | `{ date, timezone, progress, nextDose, doses, refillAlerts, adherence, pendingDrafts }` in one call. |

### Medicines

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| GET | `/medications` | `?status=ACTIVE\|PAUSED\|COMPLETED\|ARCHIVED\|all&search=` | Each item includes `schedule`, `supply { dailyUse, daysLeft, refillAlert }` and `canDelete`. |
| POST | `/medications` | `{ name, strength?, form, doseQuantity, doseUnit, instructions, foodTiming, quantityRemaining?, refillThresholdDays, schedule { times[], daysOfWeek[], startDate?, endDate?, reminderEnabled } }` | `foodTiming`: `any`, `before_food`, `with_food`, `after_food`, `empty_stomach`. `daysOfWeek`: `EVERY_DAY` or `MON`…`SUN`. |
| GET | `/medications/:id` | — | |
| PATCH | `/medications/:id` | Any of the fields above; `schedule` is partial. | A schedule change applies from now on; it never back-fills "missed". |
| PATCH | `/medications/:id/status` | `{ status }` | Pause, finish or archive. Future pending doses are cleared. |
| POST | `/medications/:id/refill` | `{ quantityAdded }` | Adds to stock. |
| DELETE | `/medications/:id` | — | Only for medicines added by mistake (`canDelete: true`, meaning no dose was ever marked taken or skipped). Otherwise 409 `HAS_HISTORY`: use status `ARCHIVED` ("Remove" in the app) instead. |

### Doses

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| GET | `/doses` | `?date=YYYY-MM-DD` | Defaults to today in the elder's time zone. |
| POST | `/doses/:doseId` | `{ status: TAKEN\|SKIPPED\|PENDING, idempotencyKey?, source?, loggedAt?, note? }` | `PENDING` is Undo. Stock goes down on TAKEN and back up on Undo. 400 `TOO_EARLY` if more than 12 h ahead. |
| POST | `/doses/sync` | `{ actions: [{ medicationId, scheduledForUtc, status, idempotencyKey, loggedAt, source }] }` | Offline queue replay, up to 200 actions. Returns one result per action. Same key twice → applied once. |
| GET | `/history` | `?from&to&status&medicationId` | Up to 62 days; default is the last 14. |
| GET | `/adherence` | `?days=7` (1–31) | `{ days, series[], summary { due, taken, takenPercent } }`, one `series` entry per day. |

### Assistant and drafts

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/assistant/chat` | `multipart/form-data`: `message`, `history` (JSON list of `{ role, content }`), `prescription` (optional image, JPEG/PNG/WebP, ≤ 5 MB) | Returns Gemini's structured reply plus `draft` (or `null`). 20 requests / minute per user. |
| GET | `/drafts` | — | Pending drafts. |
| GET | `/drafts/:id` | — | |
| POST | `/drafts/:id/check` | `{ entries }` | Re-runs the safety checks on edited times without saving. Returns `{ flags }`. |
| POST | `/drafts/:id/approve` | `{ entries: [{ index, include, name, strength, doseQuantity, doseUnit, instructions, foodTiming, daysOfWeek, times[], quantityRemaining?, updateExisting }] }` | **The only way an AI suggestion reaches the medicine list.** One transaction. Existing medicines keep their dose and strength. |
| POST | `/drafts/:id/discard` | — | |

Each draft entry from the server carries the "why": `sourceEvidence` (the words it was based on), `suggestedTimes`, `suggestionBasis` (`explicit`, `routine` or `none`), `suggestionReason`, `confidence`, and `matchedMedicationId` / `matchedTimes` when it matches a saved medicine. The draft also has `flags`: `{ level: caution|info, code, medicines[], message }`.

### Family access (elder only)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/family` | `{ caregivers: [{ id, displayName, email, phone, linkedAt }] }` |
| POST | `/family/invite` | `201 { code, expiresAt }`. A 6-character code, valid once for 24 hours. Making a new code cancels the old one. Only a hash is stored. |
| DELETE | `/family/:caregiverId` | Removes that caregiver's access straight away. |

## Caregiver: `/api/caregiver`

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/elders` | — | Each linked elder with today's progress, next dose, 7-day adherence, missed doses and refill alerts. |
| POST | `/link` | `{ code }` | Links to the elder who made the code. Spaces and lower case are fine. 404 `INVALID_CODE`, 410 `CODE_EXPIRED`. 5 tries / 15 min per account. |
| DELETE | `/elders/:elderId` | — | Stop following that elder. |

## Plain AI chat: `/api/ai`

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/chat` | Abhinav's original endpoint: same multipart body, no app context and no drafts. Signed-in users only. |
