from django.contrib import admin

from .models import AuctionOutcome, MarketPrice, StockAnalysis


@admin.register(StockAnalysis)
class StockAnalysisAdmin(admin.ModelAdmin):
    list_display = (
        "stock_listing",
        "urgency_level",
        "urgency_score",
        "unsold_risk_level",
        "unsold_risk_score",
        "recommended_action",
        "analysis_source",
        "is_ai_generated",
        "created_at",
    )
    list_filter = ("urgency_level", "unsold_risk_level", "recommended_action", "analysis_source", "is_ai_generated")
    search_fields = ("stock_listing__crop_name",)


@admin.register(AuctionOutcome)
class AuctionOutcomeAdmin(admin.ModelAdmin):
    list_display = (
        "stock_listing",
        "crop_name",
        "district",
        "quantity_kg",
        "outcome_status",
        "total_bids",
        "final_sale_price_per_kg",
        "recorded_at",
    )
    list_filter = ("outcome_status", "quality_grade")
    search_fields = ("crop_name", "district")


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
