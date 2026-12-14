from decimal import Decimal
import uuid

from django.db import models

from apps.buyers.models import BuyerProfile
from apps.farmers.models import FarmerProfile
from apps.stock.models import StockListing


def _generate_ref_code():
    return f"FR-{uuid.uuid4().hex[:8].upper()}"


class Transaction(models.Model):
    class Status(models.TextChoices):
        BID_ACCEPTED = "bid_accepted", "Bid Accepted"
        AWAITING_CONFIRMATION = "awaiting_confirmation", "Awaiting Confirmation"
        PICKUP_SCHEDULED = "pickup_scheduled", "Pickup Scheduled"
        IN_TRANSIT = "in_transit", "In Transit"
        DELIVERED = "delivered", "Delivered"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        DISPUTED = "disputed", "Disputed"

    reference_code = models.CharField(
        max_length=24, unique=True, default=_generate_ref_code
    )
    farmer = models.ForeignKey(
        FarmerProfile, on_delete=models.PROTECT, related_name="transactions"
    )
    buyer = models.ForeignKey(
        BuyerProfile, on_delete=models.PROTECT, related_name="transactions"
    )
    stock_listing = models.ForeignKey(
        StockListing, on_delete=models.PROTECT, related_name="transactions"
    )
    auction = models.OneToOneField(
        "auctions.Auction", on_delete=models.PROTECT, related_name="transaction"
    )
    winning_bid = models.OneToOneField(
        "auctions.Bid", on_delete=models.PROTECT, related_name="transaction"
    )
    quantity_kg = models.DecimalField(max_digits=14, decimal_places=2)
    agreed_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    gross_amount = models.DecimalField(max_digits=14, decimal_places=2)
    transport_expense = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    other_expenses = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    net_estimated_earnings = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    pickup_date = models.DateField(null=True, blank=True)
    delivery_address = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(
        max_length=32,
        choices=Status.choices,
        default=Status.BID_ACCEPTED,
        db_index=True,
    )
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        self.gross_amount = (
            Decimal(self.quantity_kg) * Decimal(self.agreed_price_per_kg)
        ).quantize(Decimal("0.01"))
        self.net_estimated_earnings = (
            self.gross_amount
            - Decimal(self.transport_expense)
            - Decimal(self.other_expenses)
        ).quantize(Decimal("0.01"))
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.reference_code} — {self.stock_listing.crop_name} ({self.status})"


class Delivery(models.Model):
    transaction = models.OneToOneField(
        Transaction, on_delete=models.CASCADE, related_name="delivery"
    )
    transporter_name = models.CharField(max_length=150, blank=True, default="")
    vehicle_number = models.CharField(max_length=40, blank=True, default="")
    driver_phone = models.CharField(max_length=20, blank=True, default="")
    pickup_window = models.CharField(max_length=120, blank=True, default="")
    estimated_arrival = models.DateTimeField(null=True, blank=True)
    tracking_note = models.TextField(
        blank=True,
        default="Logistics milestone tracking (status updates only; live GPS not enabled).",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Deliveries"

    def __str__(self):
        return f"Delivery for {self.transaction.reference_code}"
