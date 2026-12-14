# FarmRescue AI — System Architecture

## Overview
FarmRescue AI is a modular full-stack agricultural stock rescue and competitive auction marketplace connecting Indian farmers with bulk buyers (food processors, wholesalers, retailers, HoReCa, exporters, and FPOs).

## Layers
1. **Frontend (React + TypeScript + Vite + Tailwind CSS)**
   - Role-based portals (`Farmer`, `Buyer`, `Admin`) enforced via `ProtectedRoute` and backend JWT claims.
   - TanStack Query for caching & optimistic updates; Axios interceptors for automatic JWT refresh.
   - Recharts for harvest volume, urgency distribution, auction performance, and revenue trends.
   - Real-time auction room subscribing to Django Channels WebSockets (`/ws/auctions/{id}/`) with an automatic 5-second HTTP polling fallback.

2. **Backend (Django 6 + DRF + Channels/Daphne)**
   - Modular domain apps under `backend/apps/`: `accounts`, `farmers`, `buyers`, `stock`, `ai_engine`, `marketplace`, `auctions`, `transactions`, `notifications`, `dashboard`.
   - PostgreSQL 16 as primary transactional store with `DecimalField` financial precision and `select_for_update()` row-level locking for bids and offer acceptance.
   - OpenAPI 3 schema and Swagger UI served at `/api/schema/` and `/api/docs/`.

3. **AI & External Adapter Layer (`apps/ai_engine`)**
   - **Google Gemini AI (Backend-Only):** `rescue_analyzer.py` calls `google-genai` when `GEMINI_API_KEY` is present and validates structured JSON output.
   - **Rule-Based Fallback:** When `GEMINI_API_KEY` is absent or unreachable, a deterministic heuristic scorer computes urgency (`low`, `moderate`, `high`, `critical`) and explicitly sets `analysis_source="rule_based_fallback"` and `is_ai_generated=false`.
   - **Market Data Provider (`market_provider.py`):** Supports Agmarknet / data.gov.in feeds when `AGMARKNET_API_KEY` is configured; otherwise serves clearly labelled sample mandi reference data (`is_sample_data=true`).
   - **Weather Context Adapter:** Optional OpenWeatherMap integration when `OPENWEATHER_API_KEY` is configured; degrades gracefully without blocking analysis.
