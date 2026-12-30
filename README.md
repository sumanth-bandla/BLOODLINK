<div align="center">

# 🩸 BLOODLINK

### One Connection Can Make a Difference.

**A privacy-minded network connecting blood donors, requesters, hospitals, and blood banks.**

[Web app](apps/web/) · [Backend API](apps/backend/) · [Android app](apps/mobile/) · [Architecture](docs/architecture/phase-1.md)

</div>

---

## ✨ Project at a glance

| Area | Current implementation |
| --- | --- |
| 🖥️ Web | Responsive React + TypeScript application, Vite build |
| ⚙️ API | FastAPI, SQLAlchemy 2, Pydantic, Swagger/OpenAPI |
| 🔐 Authentication | Registration, login, Argon2 password hashing, access tokens, rotating refresh tokens |
| 🩸 Donor network | Donor profile and availability APIs, blood group and city search |
| 🏥 Requests | Blood request creation, listing, details, and cancellation |
| 💬 Live features | Authenticated WebSocket events for messages, request updates, notifications, and online presence |
| 📱 Android | Expo + React Native starter dashboard |
| 🗄️ Data | SQLite for local development; PostgreSQL/Supabase configuration and schema migration |
| 🧰 Infrastructure | Docker Compose definitions for PostgreSQL, Redis, API, and web |

> **Scope note:** This is an actively developed foundation, not a fully production-ready medical platform. Password reset and email verification, production identity and authorization review, scalable multi-instance realtime delivery, and complete call features are not finished.

## 🧭 Architecture

```mermaid
flowchart LR
    Donor[🩸 Donor / Requester] --> Web[🖥️ React web app]
    Donor --> Mobile[📱 Expo Android app]
    Web -->|HTTPS REST| API[⚙️ FastAPI]
    Web <-->|Authenticated WebSocket| API
    Mobile -->|HTTPS REST| API
    API --> DB[(🗄️ PostgreSQL / Supabase)]
    API -. local development .-> SQLite[(SQLite)]
    API -. configured service .-> Redis[(Redis)]
```

```text
BLOODLINK/
├── apps/
│   ├── web/                 # React + TypeScript + Vite
│   ├── backend/             # FastAPI app, API routes, models, tests
│   └── mobile/              # Expo / React Native
├── supabase/
│   ├── config.jsonc         # Local Supabase CLI configuration
│   └── migrations/          # PostgreSQL schema
├── docs/                    # Architecture and project notes
├── docker-compose.yml
├── .env.example
└── DEVELOPMENT_PROGRESS.md
```

## 🚀 Run locally

### Requirements

- Node.js 20+
- Python 3.11+
- Docker Desktop only if you want to run the Docker Compose or local Supabase stack

### 1. Configure environment

From the repository root:

```powershell
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r apps\backend\requirements.txt
Copy-Item .env.example .env
Copy-Item apps\web\.env.example apps\web\.env.local
```

The checked-in example values are for local development only. Never commit `.env`, `.env.local`, passwords, or production keys.

### 2. Start the API

```powershell
cd apps\backend
& ..\..\.venv\Scripts\python.exe -m pip install -r requirements.txt
& ..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

- API: <http://127.0.0.1:8000>
- Swagger: <http://127.0.0.1:8000/docs>
- Health check: <http://127.0.0.1:8000/api/v1/health>

SQLite is the default when `BLOODLINK_DATABASE_URL` is unset.

### 3. Start the web app

In another terminal:

```powershell
cd apps\web
npm.cmd ci
npm.cmd run dev
```

Open <http://127.0.0.1:5173>.

### 🐳 Docker Compose

With Docker Desktop running:

```powershell
docker compose up --build
```

### ☁️ Local Supabase

The local Supabase CLI config and schema migration are included. Docker Desktop or Podman must be installed and running:

```powershell
npx.cmd supabase start
npx.cmd supabase db reset
```

Local Studio: <http://127.0.0.1:54323>
Local PostgreSQL: `127.0.0.1:54322`

The FastAPI application remains the app’s current authentication layer. The Supabase migration has RLS enabled; policies and a full Supabase Auth integration still need to be designed and reviewed before production use.

## 🧪 Validate changes

```powershell
cd apps\web
npm.cmd run build

cd ..\backend
& ..\..\.venv\Scripts\python.exe -m pytest -q
```

The backend tests use an isolated in-memory database so test accounts and requests do not pollute the local development database.

## 📡 Real-time behavior

After signing in, the web client opens an authenticated WebSocket at `/api/v1/events/ws`. It reconnects with refresh-token rotation and receives private messages, nearby request notifications, request events, and online-presence changes.

The current event hub is process-local. A production deployment with multiple API instances needs a shared pub/sub transport (for example Redis) and additional monitoring, rate limits, and authorization review.

## ▲ Deploy the web app on Vercel

The Vercel configuration is in [`apps/web/vercel.json`](apps/web/vercel.json). In Vercel, import the repository and set the project **Root Directory** to `apps/web`; Vercel will build the Vite app and apply the SPA route fallback.

Before making a usable public deployment:

1. Create a Supabase PostgreSQL project. In its connection settings, select the session pooler for an IPv4-only host such as Render, require SSL, and keep the connection string private.
2. Create a Render Blueprint from this repository. [`render.yaml`](render.yaml) configures the API and generates separate JWT and signed-session secrets. In the prompted `BLOODLINK_DATABASE_URL`, use the Supabase session-pooler URL. Standard `postgresql://` URLs are supported.
3. Configure `VITE_API_URL` in the Vercel project’s Production environment to the Render API origin, then redeploy.
4. Test sign-in, database-backed API calls, and WebSockets on the deployed site.

The Render Blueprint uses its free plan to avoid unexpected charges; free services can sleep when idle and are not suitable for a time-critical production service. Upgrade only after selecting a paid plan. The API event hub is currently process-local, so multi-instance realtime requires shared pub/sub before scaling.

**Current web preview:** <https://bloodlink-eight-virid.vercel.app>

The public Vercel deployment currently serves the frontend only. Its backend URL is intentionally unset, so sign-in, donor/request data, and live updates stay unavailable on that public preview until the FastAPI service and hosted database are deployed. Then add `VITE_API_URL` to the Vercel project’s Production environment and redeploy.

**Do not use localhost for the deployed `VITE_API_URL`.** A browser visitor’s `127.0.0.1` points to their own computer, not the BLOODLINK server. Vercel hosts the web app; it does not make the current local API or local database public. Android app builds/distribution are separate from Vercel and are not included in this web deployment.

**Android / Google Play:** the existing Expo screen still uses hard-coded sample counts and fictional requests, so it is not ready for a public Play Store release. A release also needs an authorized Expo/Google Play account, a production API URL, store listing assets, privacy/data-safety disclosures, and end-to-end testing. Do not publish it until those requirements are complete.

## 🔐 Authentication configuration

Email/password registration and login use Argon2 password hashes and the BLOODLINK API. Access tokens stay in web-app memory; rotating refresh tokens are stored as HttpOnly cookies and revoked on logout or password reset. Production requires separate JWT and signed-session secrets. Private workspace routes require an active session. Public registration cannot assign the administrator role.

The current Vercel and Render hosts are cross-site, so production refresh cookies use `SameSite=None; Secure`. Some browsers restrict cross-site cookies; for reliable production sessions, use frontend and API custom domains under the same site.

Password recovery needs a real SMTP service. Set `BLOODLINK_SMTP_HOST`, `BLOODLINK_SMTP_PORT`, `BLOODLINK_SMTP_USERNAME`, `BLOODLINK_SMTP_PASSWORD`, and `BLOODLINK_SMTP_FROM_EMAIL` in the backend’s private environment. Until then, the API reports recovery as unavailable instead of pretending to send email.

Social login uses provider authorization-code flows; no provider login is simulated. Configure each provider’s client ID and secret only in the backend environment:

| Provider | Backend variables | Exact callback URL |
| --- | --- | --- |
| Google | `BLOODLINK_GOOGLE_CLIENT_ID`, `BLOODLINK_GOOGLE_CLIENT_SECRET` | `<BLOODLINK_BACKEND_PUBLIC_URL>/api/v1/auth/oauth/google/callback` |
| Facebook | `BLOODLINK_FACEBOOK_CLIENT_ID`, `BLOODLINK_FACEBOOK_CLIENT_SECRET` | `<BLOODLINK_BACKEND_PUBLIC_URL>/api/v1/auth/oauth/facebook/callback` |
| LinkedIn | `BLOODLINK_LINKEDIN_CLIENT_ID`, `BLOODLINK_LINKEDIN_CLIENT_SECRET` | `<BLOODLINK_BACKEND_PUBLIC_URL>/api/v1/auth/oauth/linkedin/callback` |

On Render, `RENDER_EXTERNAL_URL` supplies the backend origin unless `BLOODLINK_BACKEND_PUBLIC_URL` is explicitly set. Set `BLOODLINK_WEB_APP_URL` to the exact frontend origin. Google and LinkedIn sign-in require verified provider email claims. A provider can link to an existing account only when the stored email and provider both already prove ownership; otherwise BLOODLINK refuses unsafe automatic linking.

OAuth credentials and SMTP passwords must never be committed or placed in frontend `VITE_*` variables. Register the exact callback URLs above in each provider dashboard. The web app discovers which providers are actually configured and disables the rest.

## 🛡️ Safety and privacy

- BLOODLINK does not determine blood compatibility or donation eligibility. Qualified medical and blood-bank professionals must make those decisions.
- Public donor search does not return email addresses, phone numbers, or exact home addresses.
- Do not upload real donor or patient information to development environments.
- Do not claim end-to-end encryption: it is not implemented.
- Never store production secrets in source control or expose service-role keys in browser code.

## 📍 Project status

See [`DEVELOPMENT_PROGRESS.md`](DEVELOPMENT_PROGRESS.md) for phase status and known deployment prerequisites.
