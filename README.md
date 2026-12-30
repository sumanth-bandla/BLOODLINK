
<div align="center">

# 🩸 BLOODLINK

### Every Drop Connects. Every Connection Saves Lives.

**A Next-Generation Blood Donation & Healthcare Communication Platform**

Connecting Donors • Patients • Hospitals • Verified Blood Banks

[![Phase](https://img.shields.io/badge/Development-Phase%201-E53935?style=for-the-badge)](./)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Docker](https://img.shields.io/badge/Docker-Configured-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

<br/>

<img src="assets/images/bloodlink-banner.png" width="100%" alt="BLOODLINK Healthcare Platform Banner"/>

<br/>

**Healthcare • Technology • Humanity**

</div>

---

## 📌 01. Project Overview

BLOODLINK is a modern healthcare-focused blood donation and communication platform designed to connect blood donors, patients, hospitals, and verified blood banks through a unified digital ecosystem.

The platform aims to simplify blood donation coordination, improve communication, and make blood donation services more accessible.

### 🎯 Mission

To build a connected healthcare ecosystem where technology helps people coordinate blood donation more efficiently.

### 👥 Target Users

| User | Purpose |
|---|---|
| 🩸 Donors | Register and participate in blood donation |
| 🏥 Hospitals | Coordinate blood requirements |
| ❤️ Requesters | Submit blood requests |
| 🏦 Blood Banks | Manage verified blood services |
| 🛡️ Administrators | Manage and verify platform activities |

---

## ✨ 02. Core Features

### Healthcare Ecosystem

- Donor Management
- Blood Request Management
- Hospital Communication
- Blood Bank Verification
- Healthcare Dashboard
- Authentication Foundation
- Administrative Management

> Note: Features are implemented progressively. The current release focuses on Phase 1 infrastructure and application foundations.

---

## 🚀 03. Development Progress

### Phase 01 — Foundation

| Component | Technology | Status |
|---|---|---|
| Web Application | React 19 + TypeScript + Vite | Foundation |
| Backend API | FastAPI | Foundation |
| Database ORM | SQLAlchemy | Foundation |
| Local Database | SQLite | Configured |
| Production-style Database | PostgreSQL | Configured |
| Migrations | Alembic | Configured |
| Cache Service | Redis | Configured |
| Infrastructure | Docker Compose | Configured |
| Local Database Platform | Supabase | Configured |
| API Health Check | FastAPI | Foundation |
| Mobile Application | Expo | Initial Setup |

---

## 🧬 04. Technology Stack

<div align="center">

### Frontend

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite)

### Backend

![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge)

### Database & Infrastructure

![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=black)

</div>

---

## 🏗️ 05. System Architecture

```mermaid
flowchart TD
    A["👥 Platform Users"] --> B["React 19 Web Application"]
    A --> M["Expo Mobile Application"]

    B --> C["FastAPI Backend"]
    M --> C

    C --> D["API Routes"]
    D --> E["Business Logic"]
    E --> F["SQLAlchemy ORM"]

    F --> G["SQLite Development DB"]
    F --> H["PostgreSQL / Supabase"]

    C --> I["Redis Service"]

    style A fill:#E53935,color:#fff
    style C fill:#009688,color:#fff
    style H fill:#336791,color:#fff
```

---

## 📂 06. Project Structure

```text
BLOODLINK/
│
├── apps/
│   ├── web/
│   │   ├── src/
│   │   ├── public/
│   │   ├── package.json
│   │   └── vite.config.ts
│   │
│   ├── backend/
│   │   ├── app/
│   │   ├── tests/
│   │   └── requirements.txt
│   │
│   └── mobile/
│       ├── app/
│       ├── assets/
│       └── package.json
│
├── supabase/
│   ├── migrations/
│   └── config.toml
│
├── assets/
│   └── images/
│       └── bloodlink-banner.png
│
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

> Directory names above illustrate the intended organization. Verify against the actual repository before treating this as the exact file tree.

---

## ⚙️ 07. Installation & Setup

### Prerequisites

- Python
- Node.js
- npm
- Git
- VS Code
- Docker Desktop (for Docker and Supabase)

### Step 1 — Clone Repository

```powershell
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd BLOODLINK
```

### Step 2 — Frontend Setup

```powershell
cd apps\web
npm.cmd install
npm.cmd run dev
```

**Web Application:** http://localhost:5173

### Step 3 — Backend Setup

Open another terminal at the repository root.

```powershell
cd apps\backend

& ..\..\.venv\Scripts\python.exe -m pip install -r requirements.txt

& ..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

**Backend:** http://localhost:8000

**Swagger Documentation:** http://localhost:8000/docs

**Health Check:** http://localhost:8000/api/v1/health

---

## 🐳 08. Docker Infrastructure

Start infrastructure:

```powershell
docker compose up --build
```

Stop infrastructure:

```powershell
docker compose down
```

Docker provides the configured local infrastructure services, including PostgreSQL and Redis where defined in the Compose configuration.

---

## 🗄️ 09. Local Supabase Setup

Copy the environment template:

```powershell
Copy-Item .env.example .env
```

Start local Supabase:

```powershell
npx.cmd supabase start
```

Apply database migrations:

```powershell
npx.cmd supabase db reset
```

### Local Services

| Service | URL / Port |
|---|---|
| Supabase Studio | http://127.0.0.1:54323 |
| PostgreSQL | 54322 |

The FastAPI backend reads `BLOODLINK_DATABASE_URL` from the repository-root `.env` file.

Application authentication remains managed by the BLOODLINK backend.

---

## 📱 10. Mobile Application

Navigate to the mobile application:

```powershell
cd apps\mobile
npm.cmd install
npm.cmd run android
```

Configure the backend URL for a physical Android device:

```env
EXPO_PUBLIC_API_URL=http://YOUR_LOCAL_NETWORK_IP:8000
```

Replace the example IP with the computer's reachable local network IP.

---

## 🧪 11. Testing & Validation

### Frontend Build

```powershell
cd apps\web
npm.cmd run build
```

### Backend Tests

```powershell
cd apps\backend

& ..\..\.venv\Scripts\python.exe -m pytest
```

Validation helps identify build issues and backend test failures.

---

## 🖥️ 12. Application Preview

<div align="center">

### BLOODLINK Dashboard

<img src="assets/images/dashboard-preview.png" width="95%" alt="Dashboard Preview"/>

### Donor Interface

<img src="assets/images/donor-preview.png" width="95%" alt="Donor Interface Preview"/>

### Blood Request Interface

<img src="assets/images/request-preview.png" width="95%" alt="Blood Request Preview"/>

</div>

> Replace these placeholders with genuine application screenshots when available.

---

## 🗺️ 13. Development Roadmap

```mermaid
flowchart TD
    A["Phase 01<br/>Foundation"] --> B["Phase 02<br/>Donor & Requester Workflows"]
    B --> C["Phase 03<br/>Hospital & Blood Bank Management"]
    C --> D["Phase 04<br/>Mobile Application"]
    D --> E["Phase 05<br/>Notifications & Communication"]
    E --> F["Phase 06<br/>Security & Deployment"]

    style A fill:#16A34A,color:#fff
    style B fill:#E53935,color:#fff
    style C fill:#344054,color:#fff
    style D fill:#344054,color:#fff
    style E fill:#344054,color:#fff
    style F fill:#344054,color:#fff
```

| Phase | Development Goal |
|---|---|
| 01 | Foundation and Infrastructure |
| 02 | Donor and Requester Workflows |
| 03 | Hospital and Blood Bank Management |
| 04 | Android Mobile Application |
| 05 | Notifications and Communication |
| 06 | Security, Testing and Deployment |

---

## 🔐 14. Security & Medical Safety

BLOODLINK follows a healthcare-focused development approach.

- Protect sensitive user information.
- Never expose API keys or credentials.
- Validate incoming user data.
- Implement secure authentication.
- Restrict unauthorized access.
- Verify participating blood banks.

### Medical Disclaimer

BLOODLINK does not determine medical eligibility or blood compatibility.

All medical eligibility, blood typing, compatibility, and transfusion decisions must remain under the responsibility of qualified healthcare professionals and authorized blood banks.

---

## 🤝 15. Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Commit your changes.
5. Push your branch.
6. Submit a Pull Request.

---

## 📄 16. License

The project license has not yet been specified.

---

<div align="center">

# ❤️ BLOODLINK

### Every Drop Connects. Every Connection Saves Lives.

**Technology Connects People. Compassion Saves Lives.**

Built with ❤️ for a better-connected healthcare ecosystem.

</div>
