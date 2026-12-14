import os
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.farmers.models import Farm, FarmerProfile


def validate_stock_image_file(file_obj):
    max_mb = getattr(settings, "MAX_UPLOAD_IMAGE_SIZE_MB", 5)
    if file_obj.size > max_mb * 1024 * 1024:
        raise ValidationError(f"Image size cannot exceed {max_mb} MB.")
    ext = os.path.splitext(file_obj.name)[1].lower()
    allowed = getattr(
        settings, "ALLOWED_IMAGE_EXTENSIONS", {".jpg", ".jpeg", ".png", ".webp"}
    )
    if ext not in allowed:
        raise ValidationError(
            f"Unsupported image format '{ext}'. Allowed: {', '.join(sorted(allowed))}."
        )


class CropCategory(models.Model):
    class PerishabilityTier(models.TextChoices):
        HIGH = "high", "High Perishability (1-5 days ambient)"
        MEDIUM = "medium", "Moderate Perishability (5-21 days)"
        LOW = "low", "Low Perishability (21+ days)"

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True)
    perishability_tier = models.CharField(
        max_length=16,
        choices=PerishabilityTier.choices,
        default=PerishabilityTier.HIGH,
    )
    typical_storage_guidance = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "Crop Categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class StockListing(models.Model):
    class Unit(models.TextChoices):
        KG = "kg", "Kilograms (kg)"
        QUINTAL = "quintal", "Quintals (100 kg)"
        TON = "ton", "Metric Tons (1000 kg)"
        CRATE = "crate", "Crates (~20 kg)"

    class QualityGrade(models.TextChoices):
        GRADE_A = "grade_a", "Grade A (Export / Premium Fresh)"
        GRADE_B = "grade_b", "Grade B (Standard Mandi)"
        PROCESSING = "processing", "Processing / Juice / Dehydration Grade"

    class ContactPreference(models.TextChoices):
        PLATFORM_AND_PHONE = "platform_and_phone", "Platform & Phone"
        PLATFORM_ONLY = "platform_only", "Platform Notifications Only"
        PHONE_MORNING = "phone_morning", "Phone (6 AM – 12 PM)"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        UNDER_AUCTION = "under_auction", "Under Auction"
        SOLD = "sold", "Sold"
        EXPIRED = "expired", "Expired"
        CANCELLED = "cancelled", "Cancelled"

    UNIT_TO_KG = {
        Unit.KG: Decimal("1"),
        Unit.QUINTAL: Decimal("100"),
        Unit.TON: Decimal("1000"),
        Unit.CRATE: Decimal("20"),
    }

    farmer = models.ForeignKey(
        FarmerProfile, on_delete=models.CASCADE, related_name="stock_listings"
    )
    farm = models.ForeignKey(
        Farm,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_listings",
    )
    crop_name = models.CharField(max_length=120, db_index=True)
    category = models.ForeignKey(
        CropCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="listings",
    )
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit = models.CharField(max_length=16, choices=Unit.choices, default=Unit.KG)
    quantity_in_kg = models.DecimalField(
        max_digits=14, decimal_places=2, editable=False, default=Decimal("0.00")
    )
    quality_grade = models.CharField(
        max_length=20,
        choices=QualityGrade.choices,
        default=QualityGrade.GRADE_A,
        db_index=True,
    )
    harvest_date = models.DateField(db_index=True)
    preferred_pickup_date = models.DateField(null=True, blank=True)
    location_name = models.CharField(max_length=200)
    district = models.CharField(max_length=120, db_index=True)
    state = models.CharField(max_length=120, default="Maharashtra", db_index=True)
    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    expected_price_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    minimum_acceptable_price = models.DecimalField(max_digits=10, decimal_places=2)
    storage_conditions = models.CharField(
        max_length=150, default="Shaded ambient crates"
    )
    storage_temperature_c = models.DecimalField(
        max_digits=5, decimal_places=1, null=True, blank=True
    )
    storage_humidity_pct = models.DecimalField(
        max_digits=5, decimal_places=1, null=True, blank=True
    )
    description = models.TextField(blank=True, default="")
    contact_preference = models.CharField(
        max_length=32,
        choices=ContactPreference.choices,
        default=ContactPreference.PLATFORM_AND_PHONE,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    is_flagged = models.BooleanField(default=False, db_index=True)
    flag_reason = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "crop_name"]),
            models.Index(fields=["district", "status"]),
        ]

    def save(self, *args, **kwargs):
        factor = self.UNIT_TO_KG.get(self.unit, Decimal("1"))
        self.quantity_in_kg = (Decimal(self.quantity) * factor).quantize(Decimal("0.01"))
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.crop_name} ({self.quantity} {self.unit}) — {self.district}"


class StockImage(models.Model):
    stock_listing = models.ForeignKey(
        StockListing, on_delete=models.CASCADE, related_name="images"
    )
    image = models.ImageField(
        upload_to="stock_images/%Y/%m/",
        validators=[validate_stock_image_file],
    )
    caption = models.CharField(max_length=150, blank=True, default="")
    is_primary = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_primary", "uploaded_at"]

    def __str__(self):
        return f"Image for {self.stock_listing.crop_name} (#{self.id})"
