from decimal import Decimal
import math

from apps.buyers.models import BuyerProfile, BuyerRequirement
from apps.marketplace.models import BuyerMatch
from apps.stock.models import StockListing


def _haversine_km(lat1, lon1, lat2, lon2) -> float | None:
    if None in (lat1, lon1, lat2, lon2):
        return None
    r = 6371.0
    p1, p2 = math.radians(float(lat1)), math.radians(float(lat2))
    dp = math.radians(float(lat2) - float(lat1))
    dl = math.radians(float(lon2) - float(lon1))
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def score_buyer_for_listing(
    listing: StockListing, buyer: BuyerProfile
) -> tuple[int, list[str]]:
    score = 0
    reasons: list[str] = []
    crop_lower = listing.crop_name.lower()

    # 1. Crop Requirement & Preference (up to 40 pts)
    active_reqs = list(
        buyer.requirements.filter(is_active=True, crop_name__icontains=listing.crop_name)
    )
    pref_match = any(
        crop_lower in c.lower() or c.lower() in crop_lower
        for c in (buyer.preferred_crops or [])
    )
    if active_reqs:
        score += 40
        reasons.append(f"Active procurement requirement for {listing.crop_name}")
    elif pref_match:
        score += 32
        reasons.append(f"Listed {listing.crop_name} in preferred procurement crops")

    # 2. Quantity Fit (up to 20 pts)
    qty = Decimal(listing.quantity_in_kg)
    req_qty_fit = any(
        req.min_quantity_kg <= qty <= req.max_quantity_kg for req in active_reqs
    )
    if req_qty_fit:
        score += 20
        reasons.append("Lot volume matches buyer's active order range")
    elif buyer.min_order_kg <= qty <= buyer.max_order_kg:
        score += 15
        reasons.append("Quantity fits buyer's typical bulk order capacity")

    # 3. Geographic Proximity (up to 20 pts)
    dist_km = _haversine_km(
        listing.latitude, listing.longitude, buyer.latitude, buyer.longitude
    )
    if listing.district.lower() == buyer.district.lower():
        score += 20
        reasons.append(f"Same district ({buyer.district}) — low haulage distance")
    elif dist_km is not None and dist_km <= 150:
        score += 16
        reasons.append(f"Located ~{dist_km} km away for fast pickup")
    elif listing.state.lower() == buyer.state.lower():
        score += 12
        reasons.append(f"Same state logistics corridor ({buyer.state})")

    # 4. Quality & Buyer Type Alignment (up to 10 pts)
    if listing.quality_grade == "processing" and buyer.buyer_type == "food_processor":
        score += 10
        reasons.append("Food processor ideal for processing-grade rescue lots")
    elif listing.quality_grade == "grade_a" and buyer.buyer_type in (
        "exporter",
        "retailer",
        "hotel_restaurant",
    ):
        score += 10
        reasons.append("Premium Grade A aligns with fresh retail/export demand")
    elif buyer.buyer_type in ("wholesaler", "fpo_bulk"):
        score += 8
        reasons.append("Bulk wholesaler accepts multi-grade produce")

    # 5. Price Alignment (up to 10 pts)
    price_fit = any(
        req.max_price_per_kg is not None
        and listing.minimum_acceptable_price <= req.max_price_per_kg
        for req in active_reqs
    )
    if price_fit:
        score += 10
        reasons.append("Asking reserve falls within buyer's target ceiling price")
    elif not active_reqs:
        score += 5

    return min(100, score), reasons


def compute_matches_for_listing(listing: StockListing) -> list[BuyerMatch]:
    buyers = (
        BuyerProfile.objects.select_related("user")
        .prefetch_related("requirements")
        .filter(user__is_active=True, user__is_suspended=False)
    )
    created_or_updated = []
    for buyer in buyers:
        score, reasons = score_buyer_for_listing(listing, buyer)
        if score >= 25 and reasons:
            match_obj, _ = BuyerMatch.objects.update_or_create(
                stock_listing=listing,
                buyer=buyer,
                defaults={"match_score": score, "reasons": reasons},
            )
            created_or_updated.append(match_obj)
    return sorted(created_or_updated, key=lambda m: m.match_score, reverse=True)
