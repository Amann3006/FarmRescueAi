from decimal import Decimal

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.stock.models import StockListing

from .models import MarketPrice, StockAnalysis
from .serializers import (
    AnalyzeStockRequestSerializer,
    MarketPriceSerializer,
    RecommendPriceRequestSerializer,
    StockAnalysisSerializer,
)
from .services.market_provider import ensure_sample_market_prices, get_market_reference
from .services.rescue_analyzer import analyze_and_save_stock, analyze_stock_payload


class AnalyzeStockView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def post(self, request):
        serializer = AnalyzeStockRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        listing_id = data.get("stock_listing_id")
        if listing_id:
            listing = get_object_or_404(StockListing, id=listing_id)
            if request.user.role != "admin" and listing.farmer.user != request.user:
                raise PermissionDenied("You can only run AI analysis on your own stock listings.")
            analysis = analyze_and_save_stock(listing)
            return Response(StockAnalysisSerializer(analysis).data, status=status.HTTP_201_CREATED)

        if not data.get("crop_name") or not data.get("harvest_date"):
            return Response(
                {"detail": "Either stock_listing_id or (crop_name and harvest_date) is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        result, market_ref, weather_ctx = analyze_stock_payload(
            crop_name=data["crop_name"],
            harvest_date=data["harvest_date"],
            storage_conditions=data["storage_conditions"],
            quality_grade=data["quality_grade"],
            quantity_kg=data["quantity_kg"],
            district=data["district"],
            state=data["state"],
            temperature_c=data.get("temperature_c"),
            humidity_pct=data.get("humidity_pct"),
        )
        return Response(
            {
                **result,
                "suggested_price_min": str(result["suggested_price_min"]),
                "suggested_price_max": str(result["suggested_price_max"]),
                "market_reference": market_ref,
                "weather_context": weather_ctx,
            }
        )


class RecommendPriceView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def post(self, request):
        serializer = RecommendPriceRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        ref = get_market_reference(
            crop_name=data["crop_name"], district=data.get("district", "")
        )
        grade = data["quality_grade"]
        qty = Decimal(str(data["quantity_kg"]))

        grade_factor = Decimal("1.00")
        grade_note = "Standard Grade B benchmark"
        if grade == "grade_a":
            grade_factor = Decimal("1.08")
            grade_note = "+8% Grade A fresh premium"
        elif grade == "processing":
            grade_factor = Decimal("0.80")
            grade_note = "-20% bulk processing grade adjustment"

        bulk_factor = Decimal("0.96") if qty >= Decimal("2000") else Decimal("1.00")
        bulk_note = "4% bulk lot discount factor applied (>= 2,000 kg)" if qty >= Decimal("2000") else "Standard lot volume"

        sug_min = (Decimal(str(ref["min_price_per_kg"])) * grade_factor * bulk_factor).quantize(Decimal("0.01"))
        sug_max = (Decimal(str(ref["max_price_per_kg"])) * grade_factor * bulk_factor).quantize(Decimal("0.01"))
        sug_modal = (Decimal(str(ref["modal_price_per_kg"])) * grade_factor * bulk_factor).quantize(Decimal("0.01"))

        expected = data.get("expected_price_per_kg")
        comparison = "Within recommended mandi range"
        if expected is not None:
            if expected > sug_max:
                comparison = "Above suggested market ceiling; may slow urgent buyer bids"
            elif expected < sug_min:
                comparison = "Below reference floor; likely to attract rapid bulk offers"

        return Response(
            {
                "crop_name": data["crop_name"],
                "market_price": ref,
                "suggested_min_price_per_kg": str(sug_min),
                "suggested_modal_price_per_kg": str(sug_modal),
                "suggested_max_price_per_kg": str(sug_max),
                "price_comparison": comparison,
                "data_source": ref["source_name"],
                "is_sample_data": ref["is_sample_data"],
                "last_updated": ref["recorded_at"],
                "explanation": (
                    f"Based on {ref['mandi_name']} ({ref['district']}, {ref['state']}) modal price "
                    f"₹{ref['modal_price_per_kg']}/kg, adjusted with {grade_note} and {bulk_note}."
                ),
            }
        )


class StockAnalysisDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, listing_id):
        listing = get_object_or_404(StockListing, id=listing_id)
        analyses = StockAnalysis.objects.filter(stock_listing=listing).order_by("-created_at")
        return Response(StockAnalysisSerializer(analyses, many=True).data)


class MarketPriceListView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        ensure_sample_market_prices()
        crop = request.query_params.get("crop", "").strip()
        qs = MarketPrice.objects.all()
        if crop:
            qs = qs.filter(crop_name__icontains=crop)
        return Response(
            {
                "results": MarketPriceSerializer(qs[:30], many=True).data,
                "notice": "Reference prices marked is_sample_data=true are clearly labelled demonstration benchmarks.",
                "checked_at": timezone.now().isoformat(),
            }
        )
