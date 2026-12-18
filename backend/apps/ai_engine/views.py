from decimal import Decimal

from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsActiveNonSuspended
from apps.marketplace.services import dispatch_rescue_notifications
from apps.stock.models import StockListing

from .models import AuctionOutcome, StockAnalysis
from .serializers import (
    AnalyzeStockRequestSerializer,
    AuctionOutcomeSerializer,
    MarketAnalysisRequestSerializer,
    MarketPriceQuerySerializer,
    MarketTrendQuerySerializer,
    RecommendPriceRequestSerializer,
    StockAnalysisSerializer,
)
from .services.market_analysis import analyze_market_prices
from .services.market_provider import fetch_mandi_prices, fetch_market_trends
from .services.outcome_tracker import summarize_outcomes
from .services.rescue_analyzer import analyze_and_save_stock, analyze_stock_payload


class AnalyzeStockView(APIView):
    permission_classes = [IsActiveNonSuspended]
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
            dispatch_rescue_notifications(listing, analysis=analysis)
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
    permission_classes = [IsActiveNonSuspended]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def post(self, request):
        serializer = RecommendPriceRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        analysis = analyze_market_prices(
            crop_name=data["crop_name"],
            state=data.get("state", ""),
            district=data.get("district", ""),
            market=data.get("market", ""),
            quality_grade=data["quality_grade"],
            quantity_kg=Decimal(str(data["quantity_kg"])),
            expected_price_per_kg=data.get("expected_price_per_kg"),
            include_trends=True,
        )
        gov = analysis["government_market_data"]
        ai_rec = analysis["ai_recommendation"]
        matched = gov["matched_mandi"] or {
            "crop_name": data["crop_name"],
            "mandi_name": "Unavailable",
            "district": data.get("district", ""),
            "state": data.get("state", ""),
            "min_price_per_kg": None,
            "modal_price_per_kg": None,
            "max_price_per_kg": None,
            "source_name": gov["source_name"],
            "is_sample_data": gov["is_sample_data"],
            "recorded_at": gov["last_updated"],
        }

        return Response(
            {
                "crop_name": data["crop_name"],
                "market_price": {
                    **matched,
                    "source_name": gov["source_name"],
                    "is_sample_data": gov["is_sample_data"],
                    "recorded_at": gov["last_updated"],
                },
                "reference_price_per_kg": ai_rec["reference_price_per_kg"],
                "suggested_min_price_per_kg": ai_rec["suggested_min_price_per_kg"],
                "suggested_modal_price_per_kg": ai_rec["suggested_modal_price_per_kg"],
                "suggested_max_price_per_kg": ai_rec["suggested_max_price_per_kg"],
                "suggested_starting_auction_price_per_kg": ai_rec[
                    "suggested_starting_auction_price_per_kg"
                ],
                "price_comparison": analysis["farmer_price_comparison"]["summary"],
                "comparison_status": analysis["farmer_price_comparison"]["status"],
                "nearby_mandis": gov["nearby_mandis"],
                "price_trend": analysis["price_trend"],
                "market_insights": analysis["insights"],
                "unsold_risk_signals": analysis["unsold_risk_signals"],
                "data_source": gov["source_name"],
                "data_status": gov["data_status"],
                "is_sample_data": gov["is_sample_data"],
                "is_cached": gov["is_cached"],
                "last_updated": gov["last_updated"],
                "error": gov["error"],
                "explanation": ai_rec["explanation"],
                "disclaimer": analysis["disclaimer"],
            }
        )


class StockAnalysisDetailView(APIView):
    permission_classes = [IsActiveNonSuspended]

    def get(self, request, listing_id):
        listing = get_object_or_404(StockListing, id=listing_id)
        analyses = StockAnalysis.objects.filter(stock_listing=listing).order_by("-created_at")
        return Response(StockAnalysisSerializer(analyses, many=True).data)


class MarketPriceListView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "market"

    def get(self, request):
        query_serializer = MarketPriceQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)
        q = query_serializer.validated_data

        crop = (q.get("crop") or q.get("commodity") or "").strip()
        market = (q.get("market") or q.get("mandi") or "").strip()

        payload = fetch_mandi_prices(
            crop=crop,
            state=q.get("state", ""),
            district=q.get("district", ""),
            market=market,
            arrival_date=q.get("date", ""),
            limit=q.get("limit", 30),
            offset=q.get("offset", 0),
        )
        return Response(payload)


class MarketTrendView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "market"

    def get(self, request):
        query_serializer = MarketTrendQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)
        q = query_serializer.validated_data

        crop = (q.get("crop") or q.get("commodity") or "").strip()
        market = (q.get("market") or q.get("mandi") or "").strip()
        payload = fetch_market_trends(
            crop=crop,
            state=q.get("state", ""),
            district=q.get("district", ""),
            market=market,
            days=q.get("days", 30),
        )
        return Response(payload)


class MarketAnalysisView(APIView):
    permission_classes = [IsActiveNonSuspended]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai"

    def _run(self, raw_data):
        serializer = MarketAnalysisRequestSerializer(data=raw_data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        result = analyze_market_prices(
            crop_name=data["crop_name"],
            state=data.get("state", ""),
            district=data.get("district", ""),
            market=data.get("market", ""),
            quality_grade=data.get("quality_grade", "grade_b"),
            quantity_kg=Decimal(str(data.get("quantity_kg", 500))),
            expected_price_per_kg=data.get("expected_price_per_kg"),
            include_trends=data.get("include_trends", True),
        )
        return Response(result)

    def get(self, request):
        params = {
            "crop_name": request.query_params.get("crop") or request.query_params.get("crop_name", ""),
            "state": request.query_params.get("state", ""),
            "district": request.query_params.get("district", ""),
            "market": request.query_params.get("market") or request.query_params.get("mandi", ""),
            "quality_grade": request.query_params.get("quality_grade", "grade_b"),
            "quantity_kg": request.query_params.get("quantity_kg", 500),
            "include_trends": request.query_params.get("include_trends", "true"),
        }
        expected = request.query_params.get("expected_price_per_kg")
        if expected not in (None, ""):
            params["expected_price_per_kg"] = expected
        return self._run(params)

    def post(self, request):
        return self._run(request.data)


class OutcomeListView(APIView):
    permission_classes = [IsActiveNonSuspended]

    def get(self, request):
        user = request.user
        qs = AuctionOutcome.objects.select_related("stock_listing", "auction").all()
        if user.role == "farmer":
            qs = qs.filter(stock_listing__farmer__user=user)
        elif user.role == "buyer":
            qs = qs.filter(auction__bids__buyer__user=user).distinct()

        crop = request.query_params.get("crop", "").strip()
        if crop:
            qs = qs.filter(crop_name__icontains=crop)
        outcome_status = request.query_params.get("status", "").strip()
        if outcome_status in AuctionOutcome.OutcomeStatus.values:
            qs = qs.filter(outcome_status=outcome_status)

        return Response(
            {
                "summary": summarize_outcomes(qs),
                "results": AuctionOutcomeSerializer(qs[:100], many=True).data,
            }
        )
