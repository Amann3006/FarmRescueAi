from django.conf import settings
from django.db import models


class BuyerProfile(models.Model):
    class BuyerType(models.TextChoices):
        FOOD_PROCESSOR = "food_processor", "Food Processing Company"
        WHOLESALER = "wholesaler", "Wholesale Trader"
        RETAILER = "retailer", "Retailer / Supermarket"
        HOTEL_RESTAURANT = "hotel_restaurant", "Hotel / Restaurant / HoReCa"
        EXPORTER = "exporter", "Agricultural Exporter"
        FPO_BULK = "fpo_bulk", "FPO / Bulk Purchaser"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="buyer_profile",
    )
    business_name = models.CharField(max_length=180, db_index=True)
    buyer_type = models.CharField(
        max_length=32,
        choices=BuyerType.choices,
        default=BuyerType.WHOLESALER,
        db_index=True,
    )
    gst_number = models.CharField(max_length=30, blank=True, default="")
    city = models.CharField(max_length=120, db_index=True)
    district = models.CharField(max_length=120, db_index=True)
    state = models.CharField(max_length=120, default="Maharashtra", db_index=True)
    pincode = models.CharField(max_length=12, blank=True, default="")
    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    preferred_crops = models.JSONField(default=list, blank=True)
    min_order_kg = models.DecimalField(max_digits=12, decimal_places=2, default=100)
    max_order_kg = models.DecimalField(max_digits=12, decimal_places=2, default=25000)
    verified_business = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.business_name} ({self.get_buyer_type_display()})"


class BuyerRequirement(models.Model):
    class QualityPreference(models.TextChoices):
        ANY = "any", "Any Grade"
        GRADE_A = "grade_a", "Grade A (Premium Fresh)"
        GRADE_B = "grade_b", "Grade B (Standard Market)"
        PROCESSING = "processing", "Processing / Grade C"

    buyer = models.ForeignKey(
        BuyerProfile, on_delete=models.CASCADE, related_name="requirements"
    )
    crop_name = models.CharField(max_length=120, db_index=True)
    min_quantity_kg = models.DecimalField(max_digits=12, decimal_places=2)
    max_quantity_kg = models.DecimalField(max_digits=12, decimal_places=2)
    preferred_quality = models.CharField(
        max_length=24,
        choices=QualityPreference.choices,
        default=QualityPreference.ANY,
    )
    max_price_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    preferred_districts = models.JSONField(default=list, blank=True)
    notes = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.buyer.business_name} needs {self.crop_name} ({self.min_quantity_kg}-{self.max_quantity_kg} kg)"
