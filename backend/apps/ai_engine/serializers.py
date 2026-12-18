from rest_framework import serializers

from .models import AuctionOutcome, MarketPrice, StockAnalysis


class StockAnalysisSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockAnalysis
        fields = [
            "id",
            "stock_listing",
            "urgency_level",
            "urgency_score",
            "unsold_risk_score",
            "unsold_risk_level",
            "recommended_action",
            "recommended_action_label",
            "spoilage_risk_summary",
            "recommended_selling_priority",
            "suggested_price_min",
            "suggested_price_max",
            "suggested_buyer_categories",
            "explanation",
            "confidence_note",
            "analysis_source",
            "is_ai_generated",
            "weather_context",
            "market_demand_context",
            "created_at",
        ]


class AuctionOutcomeSerializer(serializers.ModelSerializer):
    outcome_status_display = serializers.CharField(
        source="get_outcome_status_display", read_only=True
    )

    class Meta:
        model = AuctionOutcome
        fields = [
            "id",
            "stock_listing",
            "auction",
            "crop_name",
            "district",
            "state",
            "quality_grade",
            "storage_conditions",
            "quantity_kg",
            "asking_price_per_kg",
            "minimum_price_per_kg",
            "mandi_modal_price_per_kg",
            "asking_vs_mandi_pct",
            "predicted_urgency_level",
            "predicted_urgency_score",
            "predicted_unsold_risk_score",
            "recommended_action",
            "matching_buyer_count",
            "registered_buyer_count",
            "total_bids",
            "time_to_first_bid_minutes",
            "outcome_status",
            "outcome_status_display",
            "final_sale_price_per_kg",
            "final_total_amount",
            "recorded_at",
        ]


class MarketPriceSerializer(serializers.ModelSerializer):
    class Meta:
        model = MarketPrice
        fields = [
            "id",
            "crop_name",
            "variety",
            "grade",
            "mandi_name",
            "district",
            "state",
            "arrival_date",
            "min_price_per_kg",
            "modal_price_per_kg",
            "max_price_per_kg",
            "min_price_per_quintal",
            "modal_price_per_quintal",
            "max_price_per_quintal",
            "source_name",
            "resource_id",
            "is_sample_data",
            "recorded_at",
        ]


class AnalyzeStockRequestSerializer(serializers.Serializer):
    stock_listing_id = serializers.IntegerField(required=False)
    crop_name = serializers.CharField(max_length=120, required=False)
    harvest_date = serializers.DateField(required=False)
    storage_conditions = serializers.CharField(
        max_length=150, required=False, default="Shaded ambient crates"
    )
    quality_grade = serializers.ChoiceField(
        choices=["grade_a", "grade_b", "processing"], required=False, default="grade_a"
    )
    quantity_kg = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, default=500
    )
    district = serializers.CharField(max_length=120, required=False, default="Nashik")
    state = serializers.CharField(max_length=120, required=False, default="Maharashtra")
    temperature_c = serializers.DecimalField(
        max_digits=5, decimal_places=1, required=False, allow_null=True
    )
    humidity_pct = serializers.DecimalField(
        max_digits=5, decimal_places=1, required=False, allow_null=True
    )


class RecommendPriceRequestSerializer(serializers.Serializer):
    crop_name = serializers.CharField(max_length=120)
    state = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    market = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    quality_grade = serializers.ChoiceField(
        choices=["grade_a", "grade_b", "processing"], required=False, default="grade_a"
    )
    quantity_kg = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, default=500
    )
    expected_price_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, allow_null=True
    )


class MarketPriceQuerySerializer(serializers.Serializer):
    crop = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    commodity = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    market = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    mandi = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    date = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    limit = serializers.IntegerField(min_value=1, max_value=100, required=False, default=30)
    offset = serializers.IntegerField(min_value=0, max_value=5000, required=False, default=0)


class MarketTrendQuerySerializer(serializers.Serializer):
    crop = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    commodity = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    market = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    mandi = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    days = serializers.IntegerField(min_value=7, max_value=90, required=False, default=30)


class MarketAnalysisRequestSerializer(serializers.Serializer):
    crop_name = serializers.CharField(max_length=120)
    state = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    market = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    quality_grade = serializers.ChoiceField(
        choices=["grade_a", "grade_b", "processing"], required=False, default="grade_b"
    )
    quantity_kg = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, default=500
    )
    expected_price_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, allow_null=True
    )
    include_trends = serializers.BooleanField(required=False, default=True)
