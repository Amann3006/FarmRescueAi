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


def dispatch_rescue_notifications(
    listing: StockListing,
    *,
    analysis=None,
    matches: list[BuyerMatch] | None = None,
    auction=None,
) -> dict[str, int]:
    """
    Trigger URGENCY_ALERT for farmers and BUYER_MATCH for relevant buyers
    when high/critical risk stock is analyzed or an auction is launched.
    """
    from apps.notifications.models import Notification, create_notification

    if analysis is None:
        analysis = listing.analyses.order_by("-created_at").first()
    if matches is None:
        matches = compute_matches_for_listing(listing)

    farmer_alerts = 0
    buyer_alerts = 0

    is_high_risk = bool(
        analysis
        and (
            analysis.urgency_level in ("high", "critical")
            or analysis.unsold_risk_level in ("high", "critical")
        )
    )

    stock_url = f"/stock/{listing.id}"
    target_url = f"/auctions/{auction.id}" if auction is not None else stock_url

    if is_high_risk and listing.status in (
        StockListing.Status.ACTIVE,
        StockListing.Status.UNDER_AUCTION,
    ):
        already_alerted = Notification.objects.filter(
            user=listing.farmer.user,
            notification_type=Notification.NotificationType.URGENCY_ALERT,
            action_url=stock_url,
            is_read=False,
        ).exists()
        if not already_alerted:
            action_text = (
                analysis.recommended_action_label
                or analysis.recommended_selling_priority
            )
            create_notification(
                user=listing.farmer.user,
                notification_type=Notification.NotificationType.URGENCY_ALERT,
                title=f"{analysis.urgency_level.capitalize()} rescue alert: {listing.crop_name}",
                message=(
                    f"Heuristic risk check scored {listing.quantity} {listing.unit} of {listing.crop_name} "
                    f"at {analysis.unsold_risk_score}/100 unsold risk. Recommended: {action_text}."
                ),
                action_url=target_url,
            )
            farmer_alerts += 1

    if listing.status in (
        StockListing.Status.ACTIVE,
        StockListing.Status.UNDER_AUCTION,
    ):
        min_score = 45 if (is_high_risk or auction is not None) else 65
        for match in matches[:5]:
            if match.match_score < min_score:
                continue
            buyer_user = match.buyer.user
            already_notified = Notification.objects.filter(
                user=buyer_user,
                notification_type=Notification.NotificationType.BUYER_MATCH,
                action_url=target_url,
                is_read=False,
            ).exists()
            if already_notified:
                continue
            if auction is not None:
                title = f"Matching auction open: {listing.crop_name} ({listing.quantity_in_kg} kg)"
                msg = (
                    f"{match.match_score}% match in {listing.district}, {listing.state}. "
                    f"Register before deadline to bid (starts at ₹{auction.starting_bid_per_kg}/kg)."
                )
            else:
                title = f"Urgent matching harvest: {listing.crop_name} in {listing.district}"
                msg = (
                    f"{match.match_score}% match ({listing.quantity_in_kg} kg, "
                    f"{analysis.urgency_level if analysis else 'active'} priority) near {listing.district}."
                )
            create_notification(
                user=buyer_user,
                notification_type=Notification.NotificationType.BUYER_MATCH,
                title=title,
                message=msg,
                action_url=target_url,
            )
            buyer_alerts += 1

    return {"farmer_alerts": farmer_alerts, "buyer_alerts": buyer_alerts}
