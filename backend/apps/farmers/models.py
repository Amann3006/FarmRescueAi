from django.conf import settings
from django.db import models


class FarmerProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="farmer_profile",
    )
    village = models.CharField(max_length=120, blank=True, default="")
    taluka = models.CharField(max_length=120, blank=True, default="")
    district = models.CharField(max_length=120, db_index=True)
    state = models.CharField(max_length=120, default="Maharashtra", db_index=True)
    pincode = models.CharField(max_length=12, blank=True, default="")
    kisan_id = models.CharField(max_length=50, blank=True, default="")
    preferred_language = models.CharField(max_length=40, default="English")
    bio = models.TextField(blank=True, default="")
    payout_upi_or_bank = models.CharField(max_length=120, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.full_name} — {self.district}, {self.state}"


class Farm(models.Model):
    class StorageFacility(models.TextChoices):
        NONE = "none", "Open / Field Stacked"
        SHADED_SHED = "shaded_shed", "Shaded Farm Shed"
        VENTILATED_GODOWN = "ventilated_godown", "Ventilated Godown"
        COLD_STORAGE = "cold_storage", "Cold Storage"

    farmer = models.ForeignKey(
        FarmerProfile, on_delete=models.CASCADE, related_name="farms"
    )
    name = models.CharField(max_length=150)
    location_name = models.CharField(max_length=200)
    district = models.CharField(max_length=120)
    state = models.CharField(max_length=120, default="Maharashtra")
    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    area_acres = models.DecimalField(max_digits=8, decimal_places=2, default=2.0)
    soil_type = models.CharField(max_length=80, blank=True, default="")
    storage_facility = models.CharField(
        max_length=32,
        choices=StorageFacility.choices,
        default=StorageFacility.SHADED_SHED,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} ({self.district})"
