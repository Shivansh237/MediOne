# web/

The MediOne app lives here. See the [main readme](../../readme.md) for setup.

| Folder | What's inside |
| --- | --- |
| `FRONTEND/` | React 19 + Vite app. Same code for the website and the Android app. `capacitor.config.json` is here. |
| `BACKEND/` | Express 5 API, PostgreSQL schema and seed, tests. |
| `android/` | Capacitor Android project. Run `npx cap sync android` from `FRONTEND/` before opening it in Android Studio. |

Day to day:

| Where | Command | What it does |
| --- | --- | --- |
| `BACKEND/` | `npm run dev` | API on http://localhost:3001, restarts on save |
| `FRONTEND/` | `npm run dev` | App on http://localhost:5173 |
| `BACKEND/` | `npm test` | API tests |
| `BACKEND/` | `npm run seed` | Reset the demo accounts |
