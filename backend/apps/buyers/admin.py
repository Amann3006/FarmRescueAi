from django.contrib import admin

from .models import BuyerProfile, BuyerRequirement


@admin.register(BuyerProfile)
class BuyerProfileAdmin(admin.ModelAdmin):
    list_display = ("business_name", "buyer_type", "city", "state", "verified_business")
    list_filter = ("buyer_type", "state", "verified_business")
    search_fields = ("business_name", "city", "district", "user__email")


@admin.register(BuyerRequirement)
class BuyerRequirementAdmin(admin.ModelAdmin):
    list_display = ("crop_name", "buyer", "min_quantity_kg", "max_quantity_kg", "is_active")
    list_filter = ("is_active", "preferred_quality")
    search_fields = ("crop_name", "buyer__business_name")
