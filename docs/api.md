# FarmRescue AI — REST & WebSocket API Reference

Interactive OpenAPI/Swagger documentation is live at `/api/docs/` (schema at `/api/schema/`).

## Authentication (`/api/auth/`)
- `POST /api/auth/register/` — Register Farmer or Buyer with nested profile onboarding; returns user + JWT pair.
- `POST /api/auth/login/` — Email + password login (blocks suspended accounts).
- `POST /api/auth/refresh/` — Refresh JWT access token.
- `GET/PATCH /api/auth/profile/` — Retrieve or update authenticated user and role profile.

## Stock & Categories (`/api/stock/`)
- `GET /api/stock/categories/` — List crop categories.
- `GET/POST /api/stock/` — List or create agricultural stock (`?mine=true` for farmer inventory).
- `GET/PATCH/DELETE /api/stock/{id}/` — Retrieve, update, or delete (blocked if under auction or sold).
- `POST /api/stock/{id}/upload-image/` — Multipart image upload (max 5MB; `.jpg`, `.jpeg`, `.png`, `.webp`).

## AI & Mandi Pricing (`/api/ai/`)
- `POST /api/ai/analyze-stock/` — Run Gemini AI or clearly labelled rule-based urgency & price analysis.
- `POST /api/ai/recommend-price/` — Compute grade/volume/trend-adjusted mandi price guidance, nearby mandi comparisons, optional suggested starting auction price, and source provenance.
- `GET/POST /api/ai/market-analysis/` — Authenticated market analysis separating verified government AGMARKNET data (`government_market_data`), historical trend (`price_trend`), algorithmic/AI estimates (`ai_recommendation`), farmer expected price comparison, and unsold-risk market signals with explicit scope disclaimer.
- `GET /api/ai/stock-analysis/{id}/` — Historical analyses for a stock listing.
- `GET /api/ai/market-prices/` — Fetch normalized AGMARKNET mandi prices (`?crop=`, `?state=`, `?district=`, `?market=`, `?date=YYYY-MM-DD`, `?limit=`, `?offset=`) with caching, stale-snapshot fallback, and sample mode when unconfigured.
- `GET /api/ai/market-trends/` — Fetch chronological historical price trend series (`?crop=`, `?state=`, `?district=`, `?market=`, `?days=30`) from AGMARKNET Variety-wise Daily Market Prices.

## Marketplace & Matching (`/api/marketplace/`)
- `GET /api/marketplace/` — Public/buyer discovery with search, crop, district, grade, urgency, and price filters.
- `GET /api/marketplace/recommendations/` — Ranked buyer matches for a farmer listing (`?listing_id=`) or recommended stock for a buyer.
- `GET /api/marketplace/buyers/` — Authenticated directory of active bulk buyers.

## Auctions (`/api/auctions/` & WebSocket)
- `GET/POST /api/auctions/` — List auctions or launch a new auction on active stock.
- `GET /api/auctions/{id}/` — Auction detail + bid ledger.
- `POST /api/auctions/{id}/bid/` — Atomic, row-locked bid submission.
- `GET /api/auctions/{id}/bids/` — Immutable bid history.
- `POST /api/auctions/{id}/close/` — Owner/admin early close.
- `POST /api/auctions/{id}/accept-bid/` — Owner accepts eligible bid -> creates single `Transaction` + `Delivery`.
- `GET /api/auctions/my-bids/` — Buyer's personal bid log.
- `WS /ws/auctions/{id}/?token=<jwt>` — Real-time auction event stream.

## Transactions, Notifications & Dashboards
- `GET /api/transactions/`, `GET /api/transactions/{id}/`, `PATCH /api/transactions/{id}/status/`
- `GET /api/notifications/`, `PATCH /api/notifications/{id}/read/`, `POST /api/notifications/mark-all-read/`
- `GET /api/dashboard/farmer/`, `GET /api/dashboard/buyer/`, `GET /api/dashboard/admin/`
- Admin management: `/api/dashboard/admin/users/`, `/api/dashboard/admin/listings/`, `/api/dashboard/admin/auctions/`, `/api/dashboard/admin/transactions/`
