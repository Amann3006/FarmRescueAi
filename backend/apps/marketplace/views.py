from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsActiveNonSuspended
from apps.buyers.models import BuyerProfile
from apps.stock.models import StockListing
from apps.stock.serializers import StockListingSerializer
from apps.stock.views import StockListingFilter

from .serializers import BuyerMatchSerializer, PublicBuyerDirectorySerializer
from .services import compute_matches_for_listing, score_buyer_for_listing


class MarketplaceListingView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = StockListingSerializer
    filterset_class = StockListingFilter
    search_fields = ["crop_name", "district", "location_name", "state", "description"]
    ordering_fields = [
        "created_at",
        "harvest_date",
        "expected_price_per_kg",
        "quantity_in_kg",
    ]

    def get_queryset(self):
        qs = (
            StockListing.objects.filter(
                status__in=[
                    StockListing.Status.ACTIVE,
                    StockListing.Status.UNDER_AUCTION,
                ],
                is_flagged=False,
            )
            .select_related("farmer__user", "farm", "category")
            .prefetch_related("images", "analyses", "auctions")
        )
        urgency = self.request.query_params.get("urgency")
        if urgency in ("low", "moderate", "high", "critical"):
            qs = qs.filter(analyses__urgency_level=urgency).distinct()
        return qs


class MarketplaceRecommendationsView(APIView):
    permission_classes = [IsActiveNonSuspended]

    def get(self, request):
        user = request.user
        listing_id = request.query_params.get("listing_id")

        if listing_id:
            listing = get_object_or_404(StockListing, id=listing_id)
            if user.role != "admin" and listing.farmer.user != user:
                raise PermissionDenied("Not authorized to view matches for this listing.")
            matches = compute_matches_for_listing(listing)
            return Response(BuyerMatchSerializer(matches, many=True).data)

        if user.role == "buyer":
            buyer_profile = getattr(user, "buyer_profile", None)
            if not buyer_profile:
                return Response([])
            listings = (
                StockListing.objects.filter(
                    status__in=[
                        StockListing.Status.ACTIVE,
                        StockListing.Status.UNDER_AUCTION,
                    ],
                    is_flagged=False,
                )
                .select_related("farmer__user", "category")
                .prefetch_related("images", "analyses")
            )
            scored = []
            for listing in listings:
                score, reasons = score_buyer_for_listing(listing, buyer_profile)
                if score >= 20:
                    scored.append(
                        {
                            "match_score": score,
                            "reasons": reasons,
                            "listing": StockListingSerializer(
                                listing, context={"request": request}
                            ).data,
                        }
                    )
            scored.sort(key=lambda x: x["match_score"], reverse=True)
            return Response(scored[:20])

        # Farmer without listing_id -> return matches for farmer's active listings
        if user.role == "farmer":
            listings = StockListing.objects.filter(
                farmer__user=user,
                status__in=[StockListing.Status.ACTIVE, StockListing.Status.UNDER_AUCTION],
            )
            results = []
            for listing in listings[:5]:
                matches = compute_matches_for_listing(listing)
                for m in matches[:5]:
                    results.append(BuyerMatchSerializer(m).data)
            results.sort(key=lambda x: x["match_score"], reverse=True)
            return Response(results[:20])

        return Response([])


class BuyerDirectoryView(generics.ListAPIView):
    permission_classes = [IsActiveNonSuspended]
    serializer_class = PublicBuyerDirectorySerializer
    search_fields = ["business_name", "city", "district", "state"]

    def get_queryset(self):
        return BuyerProfile.objects.filter(
            user__is_active=True, user__is_suspended=False
        ).order_by("-verified_business", "business_name")
