from decimal import Decimal

from django.db import models
from django.utils import timezone

from apps.buyers.models import BuyerProfile
from apps.farmers.models import FarmerProfile
from apps.stock.models import StockListing


class Auction(models.Model):
    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        LIVE = "live", "Live"
        CLOSED = "closed", "Closed (Awaiting Decision)"
        ACCEPTED = "accepted", "Bid Accepted"
        CANCELLED = "cancelled", "Cancelled"

    stock_listing = models.ForeignKey(
        StockListing, on_delete=models.CASCADE, related_name="auctions"
    )
    farmer = models.ForeignKey(
        FarmerProfile, on_delete=models.CASCADE, related_name="auctions"
    )
    starting_bid_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    minimum_acceptable_bid_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    min_bid_increment = models.DecimalField(
        max_digits=8, decimal_places=2, default=Decimal("0.50")
    )
    current_highest_bid_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    bid_count = models.PositiveIntegerField(default=0)
    start_time = models.DateTimeField(default=timezone.now, db_index=True)
    registration_deadline = models.DateTimeField(null=True, blank=True, db_index=True)
    end_time = models.DateTimeField(db_index=True)
    require_verified_buyer = models.BooleanField(default=False)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.LIVE, db_index=True
    )
    winning_bid = models.ForeignKey(
        "Bid",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="won_auction",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "end_time"]),
        ]

    def sync_time_status(self) -> bool:
        """Transition scheduled -> live or live -> closed based on current timestamp."""
        now = timezone.now()
        changed = False
        if self.status == self.Status.SCHEDULED and now >= self.start_time:
            self.status = self.Status.LIVE
            changed = True
        if self.status == self.Status.LIVE and now >= self.end_time:
            self.status = self.Status.CLOSED
            changed = True
        if changed:
            self.save(update_fields=["status", "updated_at"])
        return changed

    def get_highest_eligible_bid(self):
        """Return the highest bid meeting the reserve price (tie-broken by earliest time)."""
        return (
            self.bids.select_related("buyer__user")
            .filter(
                amount_per_kg__gte=self.minimum_acceptable_bid_per_kg,
                buyer__user__is_active=True,
                buyer__user__is_suspended=False,
            )
            .order_by("-amount_per_kg", "created_at")
            .first()
        )

    def __str__(self):
        return f"Auction #{self.id}: {self.stock_listing.crop_name} [{self.status}]"


class AuctionRegistration(models.Model):
    class Status(models.TextChoices):
        APPROVED = "approved", "Registered & Eligible"
        REJECTED = "rejected", "Ineligible / Rejected"
        CANCELLED = "cancelled", "Withdrawn"

    auction = models.ForeignKey(
        Auction, on_delete=models.CASCADE, related_name="registrations"
    )
    buyer = models.ForeignKey(
        BuyerProfile, on_delete=models.CASCADE, related_name="auction_registrations"
    )
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.APPROVED, db_index=True
    )
    notes = models.CharField(max_length=255, blank=True, default="")
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("auction", "buyer")
        ordering = ["registered_at"]

    def __str__(self):
        return f"{self.buyer.business_name} -> Auction #{self.auction_id} [{self.status}]"


class Bid(models.Model):
    """Immutable bid ledger entry."""

    auction = models.ForeignKey(Auction, on_delete=models.CASCADE, related_name="bids")
    buyer = models.ForeignKey(
        BuyerProfile, on_delete=models.CASCADE, related_name="bids"
    )
    amount_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    total_amount = models.DecimalField(max_digits=14, decimal_places=2)
    notes = models.CharField(max_length=255, blank=True, default="")
    is_winning = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-amount_per_kg", "-created_at"]
        indexes = [
            models.Index(fields=["auction", "-amount_per_kg"]),
        ]

    def __str__(self):
        return f"Bid ₹{self.amount_per_kg}/kg by {self.buyer.business_name} on Auction #{self.auction_id}"
