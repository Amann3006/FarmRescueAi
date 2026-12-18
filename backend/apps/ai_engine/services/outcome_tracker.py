from decimal import Decimal
import logging
from typing import Any

from django.utils import timezone

from apps.ai_engine.models import AuctionOutcome
from apps.ai_engine.services.market_provider import get_market_reference
from apps.auctions.models import Auction, AuctionRegistration

logger = logging.getLogger(__name__)


def record_auction_outcome(
    auction: Auction, *, outcome_status: str
) -> AuctionOutcome:
    """
    Persist structured auction & stock outcome data for future offline ML calibration.
    Does not claim online self-training; stores verified marketplace outcomes.
    """
    listing = auction.stock_listing
    latest_analysis = listing.analyses.order_by("-created_at").first()

    mandi_modal: Decimal | None = None
    asking_vs_mandi: Decimal | None = None
    if latest_analysis and latest_analysis.market_demand_context:
        raw_modal = latest_analysis.market_demand_context.get("mandi_modal_price_per_kg")
        if raw_modal is not None:
            mandi_modal = Decimal(str(raw_modal)).quantize(Decimal("0.01"))
    if mandi_modal is None:
        try:
            ref = get_market_reference(
                crop_name=listing.crop_name,
                district=listing.district,
                state=listing.state,
            )
            if ref.get("modal_price_per_kg") is not None:
                mandi_modal = Decimal(str(ref["modal_price_per_kg"])).quantize(
                    Decimal("0.01")
                )
        except Exception as exc:
            logger.debug("Skipping mandi lookup during outcome recording: %s", exc)

    if mandi_modal and mandi_modal > 0:
        asking_vs_mandi = (
            ((Decimal(listing.expected_price_per_kg) - mandi_modal) / mandi_modal)
            * Decimal("100")
        ).quantize(Decimal("0.01"))

    earliest_bid = auction.bids.order_by("created_at").first()
    time_to_first_bid_minutes: int | None = None
    if earliest_bid:
        delta_sec = max(
            0, int((earliest_bid.created_at - auction.start_time).total_seconds())
        )
        time_to_first_bid_minutes = delta_sec // 60

    matching_buyer_count = listing.buyer_matches.count()
    registered_buyer_count = auction.registrations.filter(
        status=AuctionRegistration.Status.APPROVED
    ).count()

    final_price = (
        auction.winning_bid.amount_per_kg
        if outcome_status == AuctionOutcome.OutcomeStatus.SOLD and auction.winning_bid
        else None
    )
    final_total = (
        auction.winning_bid.total_amount
        if outcome_status == AuctionOutcome.OutcomeStatus.SOLD and auction.winning_bid
        else None
    )

    defaults: dict[str, Any] = {
        "auction": auction,
        "crop_name": listing.crop_name,
        "district": listing.district,
        "state": listing.state,
        "quality_grade": listing.quality_grade,
        "storage_conditions": listing.storage_conditions,
        "quantity_kg": listing.quantity_in_kg,
        "asking_price_per_kg": listing.expected_price_per_kg,
        "minimum_price_per_kg": listing.minimum_acceptable_price,
        "mandi_modal_price_per_kg": mandi_modal,
        "asking_vs_mandi_pct": asking_vs_mandi,
        "predicted_urgency_level": latest_analysis.urgency_level
        if latest_analysis
        else "",
        "predicted_urgency_score": latest_analysis.urgency_score
        if latest_analysis
        else None,
        "predicted_unsold_risk_score": latest_analysis.unsold_risk_score
        if latest_analysis
        else None,
        "recommended_action": latest_analysis.recommended_action
        if latest_analysis
        else "",
        "matching_buyer_count": matching_buyer_count,
        "registered_buyer_count": registered_buyer_count,
        "total_bids": auction.bid_count,
        "time_to_first_bid_minutes": time_to_first_bid_minutes,
        "outcome_status": outcome_status,
        "final_sale_price_per_kg": final_price,
        "final_total_amount": final_total,
    }

    outcome, _ = AuctionOutcome.objects.update_or_create(
        stock_listing=listing,
        defaults=defaults,
    )
    return outcome


def summarize_outcomes(queryset) -> dict[str, Any]:
    total = queryset.count()
    sold = queryset.filter(outcome_status=AuctionOutcome.OutcomeStatus.SOLD).count()
    unsold = queryset.filter(
        outcome_status=AuctionOutcome.OutcomeStatus.UNSOLD_EXPIRED
    ).count()
    bid_times = [
        t
        for t in queryset.exclude(time_to_first_bid_minutes__isnull=True).values_list(
            "time_to_first_bid_minutes", flat=True
        )
    ]
    avg_first_bid = round(sum(bid_times) / len(bid_times), 1) if bid_times else None
    return {
        "total_outcomes": total,
        "sold_count": sold,
        "unsold_expired_count": unsold,
        "avg_time_to_first_bid_minutes": avg_first_bid,
        "training_note": (
            "Collected historical outcome dataset for future offline ML model calibration. "
            "Current scoring uses explicit heuristics and does not automatically retrain online."
        ),
        "generated_at": timezone.now().isoformat(),
    }
