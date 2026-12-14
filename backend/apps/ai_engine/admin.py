from django.contrib import admin

from .models import MarketPrice, StockAnalysis


@admin.register(StockAnalysis)
class StockAnalysisAdmin(admin.ModelAdmin):
    list_display = (
        "stock_listing",
        "urgency_level",
        "urgency_score",
        "analysis_source",
        "is_ai_generated",
        "created_at",
    )
    list_filter = ("urgency_level", "analysis_source", "is_ai_generated")
    search_fields = ("stock_listing__crop_name",)


@admin.register(MarketPrice)
class MarketPriceAdmin(admin.ModelAdmin):
    list_display = (
        "crop_name",
        "mandi_name",
        "district",
        "modal_price_per_kg",
        "is_sample_data",
        "recorded_at",
    )
    list_filter = ("is_sample_data", "state", "crop_name")
    search_fields = ("crop_name", "mandi_name", "district")
