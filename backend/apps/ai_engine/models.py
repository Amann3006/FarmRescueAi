from decimal import Decimal

from django.db import models

from apps.stock.models import StockListing


class StockAnalysis(models.Model):
    class UrgencyLevel(models.TextChoices):
        LOW = "low", "Low Urgency"
        MODERATE = "moderate", "Moderate Urgency"
        HIGH = "high", "High Urgency"
        CRITICAL = "critical", "Critical Urgency"

    class AnalysisSource(models.TextChoices):
        GEMINI_AI = "gemini_ai", "Google Gemini AI"
        RULE_BASED_FALLBACK = "rule_based_fallback", "Rule-Based Heuristic Fallback"

    class RecommendedAction(models.TextChoices):
        DIRECT_BUYER_MATCH = "direct_buyer_match", "Direct Buyer Matching"
        URGENT_AUCTION = "urgent_auction", "Urgent Auction"
        SCHEDULED_AUCTION = "scheduled_auction", "Scheduled Auction"
        FOOD_PROCESSOR_MATCH = "food_processor_match", "Food Processor Matching"
        STORAGE_HOLD = "storage_hold", "Use Verified Storage Facility"

    stock_listing = models.ForeignKey(
        StockListing, on_delete=models.CASCADE, related_name="analyses"
    )
    urgency_level = models.CharField(
        max_length=16, choices=UrgencyLevel.choices, db_index=True
    )
    urgency_score = models.PositiveSmallIntegerField(default=50)
    unsold_risk_score = models.PositiveSmallIntegerField(default=50)
    unsold_risk_level = models.CharField(
        max_length=16,
        choices=UrgencyLevel.choices,
        default=UrgencyLevel.MODERATE,
        db_index=True,
    )
    recommended_action = models.CharField(
        max_length=32,
        choices=RecommendedAction.choices,
        default=RecommendedAction.URGENT_AUCTION,
    )
    recommended_action_label = models.CharField(max_length=180, blank=True, default="")
    spoilage_risk_summary = models.TextField()
    recommended_selling_priority = models.CharField(max_length=180)
    suggested_price_min = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    suggested_price_max = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    suggested_buyer_categories = models.JSONField(default=list)
    explanation = models.TextField()
    confidence_note = models.TextField()
    analysis_source = models.CharField(
        max_length=32,
        choices=AnalysisSource.choices,
        default=AnalysisSource.RULE_BASED_FALLBACK,
    )
    is_ai_generated = models.BooleanField(default=False)
    weather_context = models.JSONField(default=dict, blank=True)
    market_demand_context = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "Stock Analyses"

    def __str__(self):
        return f"{self.stock_listing.crop_name} — {self.urgency_level} ({self.analysis_source})"


class AuctionOutcome(models.Model):
    """Historical record of sold or unsold auction outcomes for future AI calibration."""

    class OutcomeStatus(models.TextChoices):
        SOLD = "sold", "Sold via Auction"
        UNSOLD_EXPIRED = "unsold_expired", "Expired Unsold"
        CANCELLED = "cancelled", "Cancelled"

    stock_listing = models.OneToOneField(
        StockListing, on_delete=models.CASCADE, related_name="outcome"
    )
    auction = models.OneToOneField(
        "auctions.Auction",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="outcome",
    )
    crop_name = models.CharField(max_length=120, db_index=True)
    district = models.CharField(max_length=120, db_index=True)
    state = models.CharField(max_length=120)
    quality_grade = models.CharField(max_length=20)
    storage_conditions = models.CharField(max_length=150, blank=True, default="")
    quantity_kg = models.DecimalField(max_digits=14, decimal_places=2)
    asking_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    minimum_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    mandi_modal_price_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    asking_vs_mandi_pct = models.DecimalField(
        max_digits=7, decimal_places=2, null=True, blank=True
    )
    predicted_urgency_level = models.CharField(max_length=16, blank=True, default="")
    predicted_urgency_score = models.PositiveSmallIntegerField(null=True, blank=True)
    predicted_unsold_risk_score = models.PositiveSmallIntegerField(null=True, blank=True)
    recommended_action = models.CharField(max_length=32, blank=True, default="")
    matching_buyer_count = models.PositiveIntegerField(default=0)
    registered_buyer_count = models.PositiveIntegerField(default=0)
    total_bids = models.PositiveIntegerField(default=0)
    time_to_first_bid_minutes = models.PositiveIntegerField(null=True, blank=True)
    outcome_status = models.CharField(
        max_length=24, choices=OutcomeStatus.choices, db_index=True
    )
    final_sale_price_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    final_total_amount = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True
    )
    recorded_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-recorded_at"]

    def __str__(self):
        return f"Outcome #{self.id}: {self.crop_name} [{self.outcome_status}]"


class MarketPrice(models.Model):
    crop_name = models.CharField(max_length=120, db_index=True)
    variety = models.CharField(max_length=120, blank=True, default="")
    grade = models.CharField(max_length=60, blank=True, default="")
    mandi_name = models.CharField(max_length=150)
    district = models.CharField(max_length=120, db_index=True)
    state = models.CharField(max_length=120, default="Maharashtra")
    arrival_date = models.DateField(null=True, blank=True, db_index=True)
    min_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    modal_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    max_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    min_price_per_quintal = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    modal_price_per_quintal = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    max_price_per_quintal = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    source_name = models.CharField(
        max_length=160, default="Sample Reference Mandi Dataset (Demo)"
    )
    resource_id = models.CharField(max_length=64, blank=True, default="")
    is_sample_data = models.BooleanField(default=True)
    recorded_at = models.DateTimeField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-recorded_at", "crop_name"]
        indexes = [
            models.Index(fields=["crop_name", "district"]),
            models.Index(fields=["crop_name", "state", "arrival_date"]),
            models.Index(fields=["is_sample_data", "arrival_date"]),
        ]

    def __str__(self):
        label = "Sample" if self.is_sample_data else "Live"
        return f"{self.crop_name} @ {self.mandi_name}: ₹{self.modal_price_per_kg}/kg [{label}]"
