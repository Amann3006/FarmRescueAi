from django.contrib import admin

from .models import CropCategory, StockImage, StockListing


@admin.register(CropCategory)
class CropCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "perishability_tier")
    prepopulated_fields = {"slug": ("name",)}


class StockImageInline(admin.TabularInline):
    model = StockImage
    extra = 0


@admin.register(StockListing)
class StockListingAdmin(admin.ModelAdmin):
    list_display = (
        "crop_name",
        "farmer",
        "quantity",
        "unit",
        "quality_grade",
        "expected_price_per_kg",
        "status",
        "is_flagged",
    )
    list_filter = ("status", "quality_grade", "state", "is_flagged")
    search_fields = ("crop_name", "district", "farmer__user__full_name")
    inlines = [StockImageInline]
