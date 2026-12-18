import logging

from django.db import transaction
from django.utils import timezone

from apps.auctions.models import Auction, AuctionRegistration
from apps.buyers.models import BuyerProfile
from apps.notifications.models import Notification, create_notification
from apps.stock.models import StockListing

logger = logging.getLogger(__name__)


def check_buyer_auction_eligibility(
    auction: Auction, buyer: BuyerProfile | None
) -> tuple[bool, str]:
    """Verify buyer account eligibility for participating in an auction."""
    if buyer is None:
        return False, "A verified buyer profile is required to participate in auctions."
    if not buyer.user.is_active or buyer.user.is_suspended:
        return False, "Suspended or inactive accounts cannot participate in auctions."
    if auction.farmer.user_id == buyer.user_id:
        return False, "Farmers cannot register or bid on their own auction."
    if auction.require_verified_buyer and not buyer.verified_business:
        return (
            False,
            "This auction is restricted to verified business buyers only.",
        )
    return True, ""


def _safe_record_outcome(auction: Auction, outcome_status: str) -> None:
    """Delegate outcome recording when ai_engine outcome_tracker is available."""
    try:
        from apps.ai_engine.services.outcome_tracker import record_auction_outcome

        record_auction_outcome(auction, outcome_status=outcome_status)
    except Exception as exc:
        logger.warning("Outcome tracking skipped for auction %s: %s", auction.id, exc)


def finalize_closed_auction(auction: Auction) -> None:
    """
    Handle side-effects when a LIVE auction transitions to CLOSED:
    - If no bid meets the reserve price, return stock listing to ACTIVE and record unsold outcome.
    - If an eligible highest bid exists, notify the farmer to confirm award (without awarding lower bids).
    """
    highest_bid = auction.get_highest_eligible_bid()
    listing = auction.stock_listing
    if highest_bid is None:
        if listing.status == StockListing.Status.UNDER_AUCTION:
            listing.status = StockListing.Status.ACTIVE
            listing.save(update_fields=["status", "updated_at"])
        _safe_record_outcome(auction, outcome_status="unsold_expired")
        create_notification(
            user=auction.farmer.user,
            notification_type=Notification.NotificationType.AUCTION_ENDING,
            title=f"Auction #{auction.id} ended without a qualifying reserve bid",
            message=(
                f"{listing.crop_name} ({listing.quantity_in_kg} kg) returned to Active status. "
                "Consider lowering your reserve price or matching direct buyers."
            ),
            action_url=f"/stock/{listing.id}",
        )
    else:
        create_notification(
            user=auction.farmer.user,
            notification_type=Notification.NotificationType.AUCTION_ENDING,
            title=f"Auction #{auction.id} closed — Highest bid ₹{highest_bid.amount_per_kg}/kg ready",
            message=(
                f"{highest_bid.buyer.business_name} holds the highest eligible bid "
                f"(Total ₹{highest_bid.total_amount}). Review and accept to generate the order."
            ),
            action_url=f"/auctions/{auction.id}",
        )


def sync_auction_lifecycles() -> dict[str, int]:
    """
    Automatic auction lifecycle transition manager:
    SCHEDULED -> LIVE when start_time <= now
    LIVE -> CLOSED when end_time <= now
    """
    now = timezone.now()
    activated = 0
    closed = 0

    scheduled_ids = list(
        Auction.objects.filter(
            status=Auction.Status.SCHEDULED, start_time__lte=now, end_time__gt=now
        ).values_list("id", flat=True)
    )
    if scheduled_ids:
        activated = Auction.objects.filter(
            id__in=scheduled_ids, status=Auction.Status.SCHEDULED
        ).update(status=Auction.Status.LIVE, updated_at=now)

    # Scheduled auctions whose end_time also passed without opening go directly to CLOSED
    expired_ids = list(
        Auction.objects.filter(
            status__in=[Auction.Status.SCHEDULED, Auction.Status.LIVE],
            end_time__lte=now,
        ).values_list("id", flat=True)
    )
    for auc_id in expired_ids:
        with transaction.atomic():
            auc = (
                Auction.objects.select_for_update()
                .select_related("stock_listing", "farmer__user")
                .filter(id=auc_id)
                .first()
            )
            if not auc or auc.status not in (
                Auction.Status.SCHEDULED,
                Auction.Status.LIVE,
            ):
                continue
            if auc.end_time <= now:
                auc.status = Auction.Status.CLOSED
                auc.save(update_fields=["status", "updated_at"])
                finalize_closed_auction(auc)
                closed += 1

    return {"activated": activated, "closed": closed}


def is_buyer_registered_for_auction(
    auction: Auction, buyer: BuyerProfile | None
) -> bool:
    if not buyer:
        return False
    return AuctionRegistration.objects.filter(
        auction=auction,
        buyer=buyer,
        status=AuctionRegistration.Status.APPROVED,
    ).exists()
