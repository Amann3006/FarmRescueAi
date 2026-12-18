<div align="center">

# 🌱 FarmRescue AI

### **Save the Harvest. Connect the Market. Empower Farmers.**

*Smart Agricultural Stock Rescue & Competitive Bulk Auction Marketplace*

[![Python](https://img.shields.io/badge/Python-3.12%2B-14532D?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Django](https://img.shields.io/badge/Django-6.0%20%2B%20DRF-16A34A?style=for-the-badge&logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-18%20%2B%20TypeScript-0F172A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-14532D?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-16A34A?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Channels](https://img.shields.io/badge/Django_Channels-WebSockets-A3E635?style=for-the-badge&logoColor=17251C)](https://channels.readthedocs.io/)

<br />

<img src="frontend/public/images/hero-harvest.jpg" alt="FarmRescue AI — Fresh harvested Indian produce prepared for direct bulk auction dispatch" width="100%" />

<br />

**Don't Let Your Harvest Become a Loss.**  
Connecting Indian farmers directly with food processors, wholesalers, retailers, exporters, and FPOs through **AI spoilage-urgency triage**, **mandi-referenced pricing**, **smart buyer matching**, and **atomic real-time auctions**.

[Features](#-key-features) • [Visual Tour](#-visual-showcase) • [Architecture](#-system-architecture) • [macOS Setup](#-setup--run-guide-macos) • [Windows Setup](#-setup--run-guide-windows) • [Demo Accounts](#-demo-credentials) • [API & Tests](#-testing--api-docs)

</div>

---

## 📋 Table of Contents

1. [Problem Statement & Vision](#-problem-statement--vision)
2. [Visual Showcase](#-visual-showcase)
3. [Key Features by Role](#-key-features-by-role)
4. [System Architecture](#-system-architecture)
5. [AI Honesty & Market Data Policy](#-ai-honesty--market-data-policy)
6. [Technology Stack](#-technology-stack)
7. [Project Structure](#-project-structure)
8. [Setup & Run Guide (macOS)](#-setup--run-guide-macos)
9. [Setup & Run Guide (Windows)](#-setup--run-guide-windows)
10. [Demo Credentials](#-demo-credentials)
11. [Testing & API Docs](#-testing--api-docs)
12. [Security Highlights](#-security-highlights)
13. [Detailed Documentation](#-detailed-documentation)

---

## 🎯 Problem Statement & Vision

Post-harvest spoilage and distress selling cost Indian farmers billions annually—not because bulk demand is missing, but because growers lack rapid urgency assessment, transparent mandi price benchmarks, and direct access to industrial and wholesale buyers.

**FarmRescue AI** solves this end-to-end:
1. Farmers list harvested produce with grade, storage conditions, and photos.
2. The backend **AI Stock Rescue Engine** evaluates perishability and assigns a transparent urgency tier (`Low`, `Moderate`, `High`, `Critical`).
3. The **Smart Price Advisor** compares asking prices against mandi benchmarks.
4. The **Smart Matching Engine** ranks compatible bulk buyers by crop, volume, grade, distance, and price.
5. Buyers compete in **live, row-locked auctions** over WebSockets (with automatic HTTP polling fallback).
6. Farmers accept the best eligible offer to generate a single verified **Transaction & Delivery** ledger tracking gross sale, transport deductions, and net earnings.

---

## 🖼️ Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/images/crops-crates.jpg" alt="Graded Produce Crates" width="100%" />
      <br />
      <strong>Graded Farm-Gate Stock Lots</strong><br />
      <sub>Tomatoes, onions, mangoes, and green chilies tagged with quality grade, storage conditions, and AI urgency priority.</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/images/mandi-logistics.jpg" alt="Cold Chain & Bulk Dispatch" width="100%" />
      <br />
      <strong>Verified Bulk Dispatch &amp; Logistics</strong><br />
      <sub>Direct farm-to-processor pickup scheduling with transport expense tracking and milestone status updates.</sub>
    </td>
  </tr>
</table>

---

## ✨ Key Features by Role

| Role | Capabilities |
| :--- | :--- |
| **🌾 Farmer** | • Register with farm & storage profiles (`Farm` CRUD)<br>• Create/edit stock lots with multi-unit conversion (`kg`, `quintal`, `ton`, `crate`) and validated image uploads<br>• Run AI spoilage-urgency & heuristic unsold-crop risk scoring using AGMARKNET rates + live buyer demand<br>• Inspect ranked Smart Buyer Matches and receive automated urgency alerts<br>• Launch immediate or scheduled auctions (`start_time`, `registration_deadline`, `require_verified_buyer`), enforce highest-bidder rules, and accept winning bids<br>• Track gross vs. net earnings (after transport/other expenses) & update delivery milestones |
| **🏭 Bulk Buyer** | • Register as Food Processor, Wholesaler, Retailer, HoReCa, Exporter, or FPO<br>• Define active `BuyerRequirement` profiles (crop, volume range, grade, ceiling price)<br>• Search & filter marketplace by crop, district, grade, urgency tier, and price<br>• Receive `BUYER_MATCH` alerts on high-risk matching harvests & register for auctions before deadlines<br>• Place real-time competitive bids, track leading/outbid alerts, and confirm deliveries |
| **🛡️ Admin** | • Platform analytics dashboard (GMV, rescued volume kg, estimated fee, crop & urgency charts)<br>• Suspend or reinstate suspicious user accounts<br>• Flag/moderate suspicious listings and audit live auctions & transactions<br>• Full Django Admin interface at `/admin/` |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React 18 + TypeScript + Vite)"]
        UI["Role Portals: Farmer / Buyer / Admin"]
        TQ["TanStack Query + Axios JWT"]
        WSClient["WebSocket + 5s Polling Fallback"]
    end

    subgraph Backend["Backend (Django 6 + DRF + Daphne ASGI)"]
        Auth["Accounts & JWT RBAC"]
        Stock["Stock & Marketplace"]
        AI["AI Rescue & Price Engine"]
        Auction["Atomic Auctions (select_for_update)"]
        Txn["Transactions, Logistics & Notifications"]
    end

    subgraph Data["Data & External Adapters"]
        PG[("PostgreSQL 16 (17 Models)")]
        Gemini["Google Gemini API\n(or Rule-Based Fallback)"]
        Mandi["Agmarknet / e-NAM Adapter\n(or Sample Reference Data)"]
    end

    UI --> TQ --> Auth & Stock & AI & Auction & Txn
    UI <--> WSClient <--> Auction
    Auth & Stock & Auction & Txn --> PG
    AI --> Gemini
    AI --> Mandi
```

### Real-Time Atomic Bidding Flow

```mermaid
sequenceDiagram
    participant B as Buyer Client
    participant API as Django AuctionViewSet
    participant DB as PostgreSQL (Row Lock)
    participant WS as Channels / Polling
    participant F as Farmer Client

    B->>API: POST /api/auctions/{id}/bid/ (amount_per_kg)
    API->>DB: BEGIN ATOMIC + SELECT FOR UPDATE (Auction)
    API->>API: Validate status=LIVE, window, increment, buyer role
    API->>DB: Insert immutable Bid + update highest bid + notify Farmer & outbid Buyer
    DB-->>API: COMMIT
    API-->>WS: Broadcast new_bid event
    WS-->>F: Live bid ledger & notification update
```

---

## 🤝 AI Honesty & Market Data Policy

FarmRescue AI strictly avoids fabricated data or black-box claims:
- **AI Engine (`GEMINI_API_KEY`):** Calls Google Gemini on the backend only (never exposed to the browser). When `GEMINI_API_KEY` is not set or unreachable, the system uses a clearly labelled **`Rule-Based Heuristic Fallback`** (`analysis_source="rule_based_fallback"`, `is_ai_generated=false`) and never fabricates exact remaining shelf-life hours from incomplete telemetry. Both spoilage urgency and heuristic unsold-crop risk (`unsold_risk_score`, combining perishability, AGMARKNET price delta, and real `BuyerProfile`/`BuyerRequirement` demand) are explicitly labelled as rule-based heuristics—not trained ML predictions.
- **Outcome Dataset (`AuctionOutcome`):** Sold and expired-unsold auction outcomes (`crop`, `quantity_kg`, `asking_price_per_kg`, `mandi_modal_price_per_kg`, `matching_buyer_count`, `registered_buyer_count`, `time_to_first_bid_minutes`, `final_sale_price_per_kg`) are stored via `/api/ai/outcomes/` for future offline ML model training (no automatic online self-training is claimed).
- **Mandi Prices (`AGMARKNET_API_KEY`):** Uses the official Indian Government Open Government Data (`api.data.gov.in`) AGMARKNET datasets:
  - *Current Daily Price (`9ef84268-d588-465a-a308-a864a43d0070`)* for today's mandi prices across India.
  - *Variety-wise Daily Market Prices (`35985678-0d79-46b4-9ed6-6f13308a1d24`)* for historical trends and date-filtered lookups.
  - All API keys live strictly in backend `.env` (never exposed to the frontend). Responses are cached in Django (`MARKET_CACHE_TTL_SECONDS`, default `900s`) and snapshotted in `MarketPrice` so temporary outages degrade gracefully to clearly labelled cached records without inventing fake live prices. When `AGMARKNET_API_KEY` is omitted, demonstration benchmarks are explicitly tagged **`is_sample_data=true`**.
- **Unsold Crop Risk Scope:** Mandi price levels and trends provide pricing competitiveness signals, but **cannot alone predict whether a crop will remain unsold**—FarmRescue clearly distinguishes verified government prices from AI/algorithmic estimates and combines them with perishability, storage conditions, and buyer demand.
- **Logistics Tracking:** Tracks verified dispatch status milestones (`Bid Accepted` → `Pickup Scheduled` → `In Transit` → `Delivered` → `Completed`) without claiming live GPS telemetry.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Axios, React Hook Form, Zod, Recharts, Lucide React, Framer Motion, Sonner, Vitest |
| **Backend** | Python 3.12+ (tested on 3.14), Django 6, Django REST Framework, SimpleJWT, Django Filter, drf-spectacular (Swagger/OpenAPI), Channels, Daphne, Pillow, Pytest |
| **Database** | PostgreSQL 16 (17 normalized models with `DecimalField` precision and `OneToOne` transaction safeguards) |
| **AI & Adapters** | `google-genai` (Google Gemini API), Agmarknet adapter, OpenWeatherMap optional adapter |

---

## 📁 Project Structure

```text
FarmRescue/
├── backend/
│   ├── config/                 # Django settings, ASGI/WSGI, URLs, pagination
│   ├── apps/
│   │   ├── accounts/           # Custom User, JWT auth, role permissions
│   │   ├── farmers/            # FarmerProfile & Farm management
│   │   ├── buyers/             # BuyerProfile & BuyerRequirement management
│   │   ├── stock/              # CropCategory, StockListing, StockImage + upload validation
│   │   ├── ai_engine/          # StockAnalysis, MarketPrice, Gemini + fallback & Agmarknet adapter
│   │   ├── marketplace/        # BuyerMatch scoring engine & discovery APIs
│   │   ├── auctions/           # Atomic Auction & Bid ledger + WebSocket consumer
│   │   ├── transactions/       # Transaction & Delivery milestone tracking
│   │   ├── notifications/      # In-app notification center
│   │   └── dashboard/          # Farmer/Buyer/Admin analytics, moderation & seed_demo command
│   ├── manage.py
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── public/images/          # Custom editorial agricultural imagery
│   ├── src/
│   │   ├── components/         # Reusable UI primitives, AppShell, Navbar, Footer, ProtectedRoute
│   │   ├── context/            # AuthContext (JWT session & refresh)
│   │   ├── lib/                # Currency, date, countdown & class utilities
│   │   ├── pages/              # Public, Auth, Farmer, Buyer, Admin, Marketplace, Auction pages
│   │   ├── services/           # Axios client with automatic JWT refresh
│   │   └── types/              # Shared TypeScript domain interfaces
│   ├── package.json
│   └── vite.config.ts
├── docs/                       # architecture.md, database.md, api.md, setup.md
├── .env.example
└── README.md
```

---

## 🍎 Setup & Run Guide (macOS)

### Prerequisites
- **Python 3.12+** (`python3 --version`)
- **Node.js 20+ & npm** (`node --version && npm --version`)
- **PostgreSQL 16** (`brew install postgresql@16`)

### 1. Clone & Configure Environment
```bash
git clone <your-repo-url> FarmRescue
cd FarmRescue

cp .env.example .env
cp .env.example backend/.env
```
Create `frontend/.env`:
```bash
cat <<'EOF' > frontend/.env
VITE_API_BASE_URL=http://localhost:8000/api
VITE_WS_BASE_URL=ws://localhost:8000/ws
EOF
```

### 2. Initialize & Start PostgreSQL (Dedicated Local Cluster on Port `5433`)
*(Avoids colliding with any existing Postgres instance on port `5432`.)*
```bash
initdb -D .pgdata -U farmrescue --auth=trust
pg_ctl -D .pgdata -l .pgdata/postgres.log -o "-p 5433 -k /tmp" start
createdb -h 127.0.0.1 -p 5433 -U farmrescue farmrescue
```
> **Note:** When returning to the project after a reboot, start PostgreSQL again with:
> `pg_ctl -D .pgdata -l .pgdata/postgres.log -o "-p 5433 -k /tmp" start`

### 3. Backend Setup, Migrations & Seed Data
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python manage.py migrate
python manage.py seed_demo
```
Start the ASGI server (supports both HTTP REST and WebSockets):
```bash
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

### 4. Frontend Setup (New Terminal)
```bash
cd frontend
npm install
npm run dev
```
Open **`http://127.0.0.1:5173`** in your browser.

---

## 🪟 Setup & Run Guide (Windows)

### Prerequisites
- **Python 3.12+** from [python.org](https://www.python.org/downloads/) *(check **"Add Python to PATH"** during installation)*
- **Node.js 20+ LTS** from [nodejs.org](https://nodejs.org/)
- **PostgreSQL 16** from [postgresql.org/download/windows](https://www.postgresql.org/download/windows/) *(note your `postgres` superuser password during setup)*

### 1. Clone & Configure Environment (PowerShell)
```powershell
git clone <your-repo-url> FarmRescue
cd FarmRescue

Copy-Item .env.example .env
Copy-Item .env.example backend\.env
```
Create `frontend\.env`:
```powershell
@"
VITE_API_BASE_URL=http://localhost:8000/api
VITE_WS_BASE_URL=ws://localhost:8000/ws
"@ | Out-File -Encoding utf8 frontend\.env
```

### 2. Create PostgreSQL Database (Windows)
Open **Command Prompt** or **PowerShell** (ensure `C:\Program Files\PostgreSQL\16\bin` is in your `PATH`), then create the `farmrescue` role and database:
```powershell
psql -U postgres -c "CREATE USER farmrescue WITH PASSWORD 'farmrescue_dev_pass';"
psql -U postgres -c "CREATE DATABASE farmrescue OWNER farmrescue;"
```
Update `DB_PORT=5432` in `backend\.env` (Windows PostgreSQL defaults to port `5432`):
```powershell
(Get-Content backend\.env) -replace 'DB_PORT=5433', 'DB_PORT=5432' | Set-Content backend\.env
```

### 3. Backend Setup, Migrations & Seed Data (PowerShell)
```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

python manage.py migrate
python manage.py seed_demo
```
> If PowerShell blocks script activation, run: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` first, or use `.\.venv\Scripts\activate.bat` in `cmd.exe`.

Start the ASGI server:
```powershell
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

### 4. Frontend Setup (New PowerShell Window)
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://127.0.0.1:5173`** in your browser.

---

## 🔑 Demo Credentials

The `python manage.py seed_demo` command creates pre-populated accounts, stock lots, AI analyses, live auctions, bids, sample mandi prices, and an in-transit transaction. You can also click the quick-fill buttons on `/login`:

| Role | Email | Password | Portal URL |
| :--- | :--- | :--- | :--- |
| **Farmer** | `farmer@farmrescue.demo` | `FarmRescue#2026` | `/farmer/dashboard` |
| **Buyer** | `buyer@farmrescue.demo` | `FarmRescue#2026` | `/buyer/dashboard` |
| **Admin** | `admin@farmrescue.demo` | `FarmRescue#2026` | `/admin/dashboard` |

---

## 🧪 Testing & API Docs

### Run Automated Tests

**macOS / Linux:**
```bash
# Backend tests (auth, RBAC, AI/risk heuristics, AGMARKNET, buyer registration, lifecycle, outcomes)
cd backend && .venv/bin/pytest -v

# Frontend tests & production build
cd frontend && npm test && npm run build
```

**Windows (PowerShell):**
```powershell
# Backend tests
cd backend; .\.venv\Scripts\pytest.exe -v

# Frontend tests & production build
cd frontend; npm test; npm run build
```

### Interactive API Documentation & AGMARKNET Setup
1. Register for a free API key at [data.gov.in](https://data.gov.in/) and set `AGMARKNET_API_KEY=<your-key>` inside `backend/.env` (never commit real keys).
2. Optional tuning variables in `backend/.env`:
   - `AGMARKNET_DAILY_RESOURCE_ID=9ef84268-d588-465a-a308-a864a43d0070`
   - `AGMARKNET_HISTORICAL_RESOURCE_ID=35985678-0d79-46b4-9ed6-6f13308a1d24`
   - `AGMARKNET_TIMEOUT_SECONDS=15`
   - `MARKET_CACHE_TTL_SECONDS=900`
3. Once the backend is running on port `8000`:
   - **Swagger UI:** `http://127.0.0.1:8000/api/docs/`
   - **OpenAPI 3 Schema:** `http://127.0.0.1:8000/api/schema/`
   - **Django Admin:** `http://127.0.0.1:8000/admin/`
   - **Health Check:** `http://127.0.0.1:8000/api/health/`
   - **Live Mandi Prices:** `GET http://127.0.0.1:8000/api/ai/market-prices/?crop=Onion&state=Maharashtra`
   - **Historical Trends:** `GET http://127.0.0.1:8000/api/ai/market-trends/?crop=Onion&state=Maharashtra&district=Nashik`
   - **AI Market Analysis (JWT):** `POST http://127.0.0.1:8000/api/ai/market-analysis/`

---

## 🔒 Security Highlights

- **Backend-Enforced RBAC & Token Revocation:** `IsFarmer`, `IsBuyer`, `IsAdminUserRole`, `IsActiveNonSuspended`, refresh-token blacklisting on `POST /api/auth/logout/`, and short-lived signed WebSocket tickets (`POST /api/auth/ws-ticket/`) rejecting unauthenticated WebSocket connections (`4401`).
- **Auction Eligibility & Highest-Bidder Rules:** `AuctionRegistration` enforces `registration_deadline` and optional `verified_business` checks before bidding; `accept-bid/` enforces awarding only to the highest eligible valid bid meeting the reserve price.
- **Atomic Concurrency Control:** Competing bids and offer acceptance use `@transaction.atomic` + `SELECT FOR UPDATE` row locking and a `OneToOneField` constraint on `Transaction.auction` to prevent duplicate payouts.
- **Lifecycle Automation:** `sync_auction_lifecycles()` (and `python manage.py sync_auctions`) transitions `SCHEDULED → LIVE → CLOSED` and records unsold/sold outcomes.
- **Server-Side Pricing Math:** Bid totals and net earnings are calculated on the backend with `DecimalField` (never trusting frontend totals).
- **Validated Uploads & Secret Hygiene:** Stock images enforce format (`.jpg`, `.jpeg`, `.png`, `.webp`) and `5 MB` size limits; API keys remain strictly on the backend.

---

## 📚 Detailed Documentation

- [System Architecture](docs/architecture.md)
- [Database Schema (17 Models)](docs/database.md)
- [REST & WebSocket API Reference](docs/api.md)
- [Quick Setup & Run Notes](docs/setup.md)
