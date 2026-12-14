# FarmRescue AI — Local Setup & Run Guide

## Prerequisites
- Python 3.12+ (tested on Python 3.14)
- Node.js 20+ & npm
- PostgreSQL 16 (`initdb`, `pg_ctl`, `psql`)

## 1. Environment Configuration
Copy `.env.example` to `.env` (and `backend/.env`, `frontend/.env`).
- Leave `GEMINI_API_KEY` empty to run with the clearly labelled rule-based fallback, or provide a Google Gemini API key on the backend.
- Leave `AGMARKNET_API_KEY` / `OPENWEATHER_API_KEY` empty to use the clearly labelled sample mandi reference data and local storage context.

## 2. Start PostgreSQL
If using the project-local cluster on port `5433`:
```bash
pg_ctl -D .pgdata -l .pgdata/postgres.log -o "-p 5433 -k /tmp" start
```

## 3. Backend Setup & Seed Data
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

## 4. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## 5. Seeded Demo Accounts
- **Farmer:** `farmer@farmrescue.demo` / `FarmRescue#2026`
- **Buyer:** `buyer@farmrescue.demo` / `FarmRescue#2026`
- **Admin:** `admin@farmrescue.demo` / `FarmRescue#2026`

## 6. Running Automated Tests
```bash
# Backend
cd backend && .venv/bin/pytest -v

# Frontend
cd frontend && npm test && npm run build
```
