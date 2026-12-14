from rest_framework import serializers

from .models import MarketPrice, StockAnalysis


class StockAnalysisSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockAnalysis
        fields = [
            "id",
            "stock_listing",
            "urgency_level",
            "urgency_score",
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
            "created_at",
        ]


class MarketPriceSerializer(serializers.ModelSerializer):
    class Meta:
        model = MarketPrice
        fields = [
            "id",
            "crop_name",
            "mandi_name",
            "district",
            "state",
            "min_price_per_kg",
            "modal_price_per_kg",
            "max_price_per_kg",
            "source_name",
            "is_sample_data",
            "recorded_at",
        ]


class AnalyzeStockRequestSerializer(serializers.Serializer):
    stock_listing_id = serializers.IntegerField(required=False)
    crop_name = serializers.CharField(max_length=120, required=False)
    harvest_date = serializers.DateField(required=False)
    storage_conditions = serializers.CharField(max_length=150, required=False, default="Shaded ambient crates")
    quality_grade = serializers.ChoiceField(
        choices=["grade_a", "grade_b", "processing"], required=False, default="grade_a"
    )
    quantity_kg = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=500)
    district = serializers.CharField(max_length=120, required=False, default="Nashik")
    state = serializers.CharField(max_length=120, required=False, default="Maharashtra")
    temperature_c = serializers.DecimalField(max_digits=5, decimal_places=1, required=False, allow_null=True)
    humidity_pct = serializers.DecimalField(max_digits=5, decimal_places=1, required=False, allow_null=True)


class RecommendPriceRequestSerializer(serializers.Serializer):
    crop_name = serializers.CharField(max_length=120)
    district = serializers.CharField(max_length=120, required=False, default="")
    quality_grade = serializers.ChoiceField(
        choices=["grade_a", "grade_b", "processing"], required=False, default="grade_a"
    )
    quantity_kg = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=500)
    expected_price_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, allow_null=True
    )
