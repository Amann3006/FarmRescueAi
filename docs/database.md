# FarmRescue AI — Database Architecture (PostgreSQL)

All 17 domain models reside in normalized PostgreSQL tables with foreign-key constraints, composite indexes, timestamps, and `DecimalField` precision for financial and weight values.

## Models & Key Relationships
1. **`accounts.User`** — Custom email-authenticated user (`role`: `farmer` | `buyer` | `admin`, `is_verified`, `is_suspended`).
2. **`farmers.FarmerProfile`** — `OneToOneField(User)` holding village, taluka, district, state, pincode, payout UPI/bank reference.
3. **`farmers.Farm`** — `ForeignKey(FarmerProfile)` storing farm coordinates, acreage, soil type, and `storage_facility`.
4. **`buyers.BuyerProfile`** — `OneToOneField(User)` storing `business_name`, `buyer_type`, GSTIN, city/district/state, preferred crops, and min/max order capacity.
5. **`buyers.BuyerRequirement`** — `ForeignKey(BuyerProfile)` specifying active crop, volume range, quality grade, and target ceiling price.
6. **`stock.CropCategory`** — Crop taxonomy with `perishability_tier` (`high` | `medium` | `low`).
7. **`stock.StockListing`** — `ForeignKey(FarmerProfile)`, optional `ForeignKey(Farm)`, `ForeignKey(CropCategory)`, quantity + normalized `quantity_in_kg`, prices (`expected_price_per_kg`, `minimum_acceptable_price`), storage telemetry, and status lifecycle (`draft`, `active`, `under_auction`, `sold`, `expired`, `cancelled`).
8. **`stock.StockImage`** — `ForeignKey(StockListing)` with 5MB / extension upload validation.
9. **`ai_engine.StockAnalysis`** — `ForeignKey(StockListing)` storing urgency tier/score, risk summary, suggested price range, explanation, confidence note, and `analysis_source` (`gemini_ai` vs `rule_based_fallback`).
10. **`ai_engine.MarketPrice`** — Mandi reference prices with `is_sample_data` and `source_name` provenance.
11. **`marketplace.BuyerMatch`** — Ranked match (`unique_together: (stock_listing, buyer)`) with weighted `match_score` and human-readable `reasons`.
12. **`auctions.Auction`** — `ForeignKey(StockListing)` and `ForeignKey(FarmerProfile)`, reserve/starting/increment rules, start/end timestamps, `current_highest_bid_per_kg`, and `winning_bid`.
13. **`auctions.Bid`** — Immutable bid ledger (`ForeignKey(Auction)`, `ForeignKey(BuyerProfile)`), server-computed `total_amount`.
14. **`transactions.Transaction`** — `OneToOneField(Auction)` and `OneToOneField(Bid)` preventing duplicate transactions at the database constraint level; automatically computes `gross_amount` and `net_estimated_earnings`.
15. **`transactions.Delivery`** — `OneToOneField(Transaction)` storing transporter, vehicle number, pickup window, and milestone tracking notes.
16. **`notifications.Notification`** — `ForeignKey(User)` for bid, outbid, auction won, match, urgency, and delivery alerts.
17. **`dashboard.PlatformSetting`** — Platform fee percentage and auction defaults.
