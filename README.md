# BLOODLINK

BLOODLINK is a healthcare-focused blood donation and communication platform for connecting donors, requesters, hospitals, and verified blood banks.

## Phase 1 Status

The foundation phase includes:

- React 19 + TypeScript + Vite web application
- Responsive healthcare dashboard
- FastAPI backend with modular API structure
- SQLAlchemy database foundation
- SQLite local development database
- PostgreSQL Docker configuration
- Alembic migration setup
- Redis Docker service
- API and database health check
- Docker Compose infrastructure
- CORS configuration and environment templates

## Local Development

### Web

```powershell
cd apps\web
npm.cmd install
npm.cmd run dev
```

Web URL: http://localhost:5173

### Backend

```powershell
cd apps\backend
& ..\..\.venv\Scripts\python.exe -m pip install -r requirements.txt
& ..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

API URL: http://localhost:8000
Swagger: http://localhost:8000/docs
Health: http://localhost:8000/api/v1/health

### Docker

```powershell
docker compose up --build
```

### Local Supabase

Supabase CLI configuration and the initial schema migration are under `supabase/`.
Copy `.env.example` to `.env`, then start the local Supabase stack (requires Docker Desktop):

```powershell
Copy-Item .env.example .env
npx.cmd supabase start
```

The backend reads `BLOODLINK_DATABASE_URL` from the repository-root `.env` and connects to the local Supabase PostgreSQL database on port `54322`. Apply the schema with:

```powershell
npx.cmd supabase db reset
```

Local Supabase Studio is normally available at http://127.0.0.1:54323. The initial local setup uses Supabase PostgreSQL as the backend database; BLOODLINK’s FastAPI authentication remains the application authentication layer.

## Validation

```powershell
cd apps\web
npm.cmd run build

cd ..\backend
& ..\..\.venv\Scripts\python.exe -m pytest
```

## Safety

BLOODLINK does not determine medical eligibility or blood compatibility. Those decisions must remain with qualified medical and blood-bank professionals.

## Mobile

```powershell
cd apps\mobile
npm.cmd install
npm.cmd run android
```

Set `EXPO_PUBLIC_API_URL` to the backend URL for a physical Android device.
