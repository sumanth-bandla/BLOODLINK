# Phase 1 Architecture

The web application is a Vite React client served independently of the FastAPI backend during development.

The backend uses FastAPI route modules, Pydantic settings, SQLAlchemy 2 sessions, and a health router. SQLite provides a self-contained local default. PostgreSQL is the production and Docker database target.

Docker Compose provides PostgreSQL, Redis, the API, and the built web application. Sensitive configuration is supplied through environment variables and `.env.example` templates.
