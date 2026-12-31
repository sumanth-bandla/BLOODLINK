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

> **Scope note:** This is an actively developed foundation, not a fully production-ready medical platform. Password-recovery email delivery requires SMTP credentials; social login requires real provider credentials; production identity and authorization review, scalable multi-instance realtime delivery, and complete call features remain outstanding.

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

The FastAPI API owns BLOODLINK authentication; Supabase is used as a PostgreSQL host, not as the identity provider. The API's production schema is managed by Alembic under `apps/backend/migrations`.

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

The current event hub is process-local. Vercel Fluid Compute supports WebSockets, but function instances do not share this in-memory event state. Reliable broadcasts across instances need a shared pub/sub transport (for example Redis), along with additional monitoring, rate limits, and authorization review.

## ▲ Deploy BLOODLINK on Vercel

The frontend and API are separate Vercel projects backed by the same repository:

1. The frontend project uses **Root Directory** `apps/web` and [`apps/web/vercel.json`](apps/web/vercel.json) to build the Vite app and apply the SPA route fallback.
2. Create a second Vercel project from this repository for the API, with **Root Directory** `apps/backend`. Vercel detects FastAPI from `app/main.py` and `requirements.txt`. [`apps/backend/vercel.json`](apps/backend/vercel.json) enables Fluid Compute and places the function in Mumbai (`bom1`), near the Supabase database.
3. Configure the API project's Production environment variables before deploying:

   | Variable | Value |
   | --- | --- |
   | `BLOODLINK_ENVIRONMENT` | `production` |
   | `BLOODLINK_DATABASE_URL` | Supabase session-pooler connection string with SSL; keep the password private |
   | `BLOODLINK_JWT_SECRET` | Unique, randomly generated secret |
   | `BLOODLINK_SESSION_SECRET` | A different unique, randomly generated secret |
   | `BLOODLINK_CORS_ORIGINS` | `["https://bloodlink-eight-virid.vercel.app"]` |
   | `BLOODLINK_WEB_APP_URL` | `https://bloodlink-eight-virid.vercel.app` |
   | `BLOODLINK_BACKEND_PUBLIC_URL` | The API project's assigned production origin |

The API refuses to start in Vercel production unless `BLOODLINK_ENVIRONMENT` is `production`, both signing secrets are different and at least 32 characters, the web URL and CORS origins use HTTPS, and the database URL uses PostgreSQL with SSL. This prevents a misconfigured deployment from silently using development secrets or ephemeral SQLite storage.

4. Apply the database schema from `apps/backend` with the production database URL loaded privately in the migration environment:

   ```powershell
   python -m alembic upgrade head
   ```

   Production startup deliberately does not call `create_all`; do not deploy the API until this migration succeeds. Local development continues to create its SQLite schema automatically.
5. After the API deploys, set `VITE_API_URL` in the frontend project's Production environment to the API origin and redeploy the frontend. This value is public, must be an HTTPS origin, and must not contain `/api/v1`.
6. Verify `https://<api-domain>/api/v1/health` reports a connected database and the current migration, and `/api/v1/auth/providers` reports each configured provider. The login/register UI checks database and migration health before enabling authentication buttons.

**Current web preview:** <https://bloodlink-eight-virid.vercel.app>

The public Vercel deployment currently serves the frontend only. Its backend URL is intentionally unset, so sign-in, donor/request data, and live updates stay unavailable on that public preview until the separate FastAPI project and hosted database are connected. Password recovery additionally needs SMTP settings; social login needs real OAuth app credentials and callback URLs as described below.

**Do not use localhost for the deployed `VITE_API_URL`.** A browser visitor’s `127.0.0.1` points to their own computer, not the BLOODLINK server. Android app builds/distribution are separate from this web/API deployment.

**Android / Google Play:** the existing Expo screen still uses hard-coded sample counts and fictional requests, so it is not ready for a public Play Store release. A release also needs an authorized Expo/Google Play account, a production API URL, store listing assets, privacy/data-safety disclosures, and end-to-end testing. Do not publish it until those requirements are complete.

## 🔐 Authentication configuration

Email/password registration and login use Argon2 password hashes and the BLOODLINK API. Access tokens stay in web-app memory and are bound to an active server-side session; rotating refresh tokens are stored as HttpOnly cookies and revoked on logout or password reset. Cookie refresh/logout requests validate the browser `Origin` against the CORS allowlist. Production requires separate JWT and signed-session secrets. Private workspace routes require an active session. Public registration cannot assign the administrator role.

The default Vercel frontend and API domains are cross-site, so production refresh cookies use `SameSite=None; Secure`. Some browsers restrict cross-site cookies; for reliable production sessions, use frontend and API custom domains under the same site.

Password recovery needs a real SMTP service. Set `BLOODLINK_SMTP_HOST`, `BLOODLINK_SMTP_PORT`, `BLOODLINK_SMTP_USERNAME`, `BLOODLINK_SMTP_PASSWORD`, and `BLOODLINK_SMTP_FROM_EMAIL` in the backend’s private environment. Until then, the API reports recovery as unavailable instead of pretending to send email.

Social login uses provider authorization-code flows; no provider login is simulated. Configure the provider apps first, then set each client ID and secret only in the API project's private Production environment:

| Provider | Backend variables | Exact callback URL |
| --- | --- | --- |
| Google | `BLOODLINK_GOOGLE_CLIENT_ID`, `BLOODLINK_GOOGLE_CLIENT_SECRET` | `<BLOODLINK_BACKEND_PUBLIC_URL>/api/v1/auth/oauth/google/callback` |
| Facebook | `BLOODLINK_FACEBOOK_CLIENT_ID`, `BLOODLINK_FACEBOOK_CLIENT_SECRET` | `<BLOODLINK_BACKEND_PUBLIC_URL>/api/v1/auth/oauth/facebook/callback` |
| LinkedIn | `BLOODLINK_LINKEDIN_CLIENT_ID`, `BLOODLINK_LINKEDIN_CLIENT_SECRET` | `<BLOODLINK_BACKEND_PUBLIC_URL>/api/v1/auth/oauth/linkedin/callback` |

Use the API project's stable production domain in `BLOODLINK_BACKEND_PUBLIC_URL`; do not register a one-off Vercel deployment URL. Set `BLOODLINK_WEB_APP_URL` to the exact frontend origin and include only that origin in `BLOODLINK_CORS_ORIGINS`. Google and LinkedIn sign-in require verified provider email claims. A provider can link to an existing account only when the stored email and provider both already prove ownership; otherwise BLOODLINK refuses unsafe automatic linking.

### Provider application setup

The callback URI for each provider is the exact URI in the table above. Replace `<BLOODLINK_BACKEND_PUBLIC_URL>` with the API's HTTPS origin, for example `https://api.example.com`. Do not use the frontend URL as the OAuth callback.

- **Google:** In Google Cloud Console, select a project, configure the OAuth consent screen and authorized domains, then create an OAuth client of type **Web application**. Add the exact Google callback under **Authorized redirect URIs**. Add test users while the consent screen is in testing. Put the client ID and client secret in the API environment.
- **Facebook:** In Meta for Developers, create an app, add **Facebook Login**, and set **Valid OAuth Redirect URIs** to the exact Facebook callback. Request the `email` and `public_profile` permissions, configure the app's public domain/privacy details, and switch to Live mode after Meta's required review. Put the app ID and app secret in the API environment.
- **LinkedIn:** In LinkedIn Developers, create an app, request the **Sign In with LinkedIn using OpenID Connect** product, and add the exact LinkedIn callback under its authorized redirect URLs. Put the client ID and client secret in the API environment.

After adding or rotating credentials, redeploy the API and confirm the provider reports `true` from `/api/v1/auth/providers`. Provider secrets must never use a `VITE_` variable or appear in browser bundles. OAuth callbacks issue a session only after the backend validates the provider response and identity; callback and state failures return the user to the login form without authenticating them.

OAuth credentials and SMTP passwords must never be committed or placed in frontend `VITE_*` variables. Register the exact callback URLs above in each provider dashboard. The web app discovers which providers are actually configured and disables the rest.

## 🛡️ Safety and privacy

- BLOODLINK does not determine blood compatibility or donation eligibility. Qualified medical and blood-bank professionals must make those decisions.
- Public donor search does not return email addresses, phone numbers, or exact home addresses.
- Do not upload real donor or patient information to development environments.
- Do not claim end-to-end encryption: it is not implemented.
- Never store production secrets in source control or expose service-role keys in browser code.

## 📍 Project status

See [`DEVELOPMENT_PROGRESS.md`](DEVELOPMENT_PROGRESS.md) for phase status and known deployment prerequisites.
