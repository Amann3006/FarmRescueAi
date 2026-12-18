from decimal import Decimal

from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import IsAdminUserRole, IsBuyer, IsFarmer
from apps.accounts.serializers import UserSerializer
from apps.ai_engine.models import StockAnalysis
from apps.auctions.models import Auction, AuctionRegistration, Bid
from apps.auctions.serializers import AuctionSerializer
from apps.auctions.services import sync_auction_lifecycles
from apps.stock.models import StockListing
from apps.stock.serializers import StockListingSerializer
from apps.transactions.models import Transaction
from apps.transactions.serializers import TransactionSerializer

from .models import PlatformSetting


class FarmerDashboardView(APIView):
    permission_classes = [IsFarmer]

    def get(self, request):
        listings = StockListing.objects.filter(farmer__user=request.user).prefetch_related(
            "analyses"
        )
        auctions = Auction.objects.filter(farmer__user=request.user)
        txns = Transaction.objects.filter(farmer__user=request.user)

        active_listings = listings.filter(
            status__in=[StockListing.Status.ACTIVE, StockListing.Status.UNDER_AUCTION]
        )
        sold_listings = listings.filter(status=StockListing.Status.SOLD)

        # Distinguish actual confirmed/completed revenue vs estimated unsold potential
        actual_gross = txns.exclude(
            status=Transaction.Status.CANCELLED
        ).aggregate(total=Sum("gross_amount"))["total"] or Decimal("0.00")
        actual_net = txns.exclude(
            status=Transaction.Status.CANCELLED
        ).aggregate(total=Sum("net_estimated_earnings"))["total"] or Decimal("0.00")

        estimated_unsold_value = Decimal("0.00")
        high_risk_count = 0
        urgency_counts = {"low": 0, "moderate": 0, "high": 0, "critical": 0}
        rescue_opportunities = []

        active_auction_map = {
            a.stock_listing_id: a.id
            for a in auctions.filter(
                status__in=[
                    Auction.Status.SCHEDULED,
                    Auction.Status.LIVE,
                    Auction.Status.CLOSED,
                ]
            )
        }

        for item in listings:
            analyses = list(item.analyses.all())
            latest = max(analyses, key=lambda a: a.created_at) if analyses else None
            if latest:
                urgency_counts[latest.urgency_level] = (
                    urgency_counts.get(latest.urgency_level, 0) + 1
                )
                if (
                    (
                        latest.urgency_level in ("high", "critical")
                        or latest.unsold_risk_level in ("high", "critical")
                    )
                    and item.status in (StockListing.Status.ACTIVE, StockListing.Status.UNDER_AUCTION)
                ):
                    high_risk_count += 1
                if item.status in (
                    StockListing.Status.ACTIVE,
                    StockListing.Status.UNDER_AUCTION,
                    StockListing.Status.DRAFT,
                ):
                    rescue_opportunities.append(
                        {
                            "listing_id": item.id,
                            "crop_name": item.crop_name,
                            "quantity": str(item.quantity),
                            "unit": item.unit,
                            "quantity_in_kg": str(item.quantity_in_kg),
                            "status": item.status,
                            "urgency_level": latest.urgency_level,
                            "urgency_score": latest.urgency_score,
                            "unsold_risk_level": latest.unsold_risk_level,
                            "unsold_risk_score": latest.unsold_risk_score,
                            "recommended_action": latest.recommended_action,
                            "recommended_action_label": latest.recommended_action_label,
                            "active_auction_id": active_auction_map.get(item.id),
                        }
                    )
            if item.status in (StockListing.Status.ACTIVE, StockListing.Status.UNDER_AUCTION):
                estimated_unsold_value += Decimal(item.quantity_in_kg) * Decimal(
                    item.expected_price_per_kg
                )

        rescue_opportunities.sort(
            key=lambda x: (x["unsold_risk_score"], x["urgency_score"]), reverse=True
        )

        rescued_kg = sold_listings.aggregate(total=Sum("quantity_in_kg"))["total"] or Decimal("0.00")
        total_listed_kg = listings.aggregate(total=Sum("quantity_in_kg"))["total"] or Decimal("0.00")

        stock_by_crop = list(
            listings.values("crop_name")
            .annotate(total_kg=Sum("quantity_in_kg"), lots=Count("id"))
            .order_by("-total_kg")[:8]
        )
        sales_over_time = list(
            txns.exclude(status=Transaction.Status.CANCELLED)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(gross=Sum("gross_amount"), net=Sum("net_estimated_earnings"))
            .order_by("day")
        )
        auction_perf = [
            {
                "name": f"#{a.id} {a.stock_listing.crop_name}",
                "starting_bid": float(a.starting_bid_per_kg),
                "highest_bid": float(a.current_highest_bid_per_kg or a.starting_bid_per_kg),
                "bids": a.bid_count,
            }
            for a in auctions.select_related("stock_listing").order_by("-created_at")[:8]
        ]

        return Response(
            {
                "summary": {
                    "total_listings": listings.count(),
                    "active_listings": active_listings.count(),
                    "high_risk_stock": high_risk_count,
                    "auctions_in_progress": auctions.filter(
                        status__in=[Auction.Status.LIVE, Auction.Status.SCHEDULED]
                    ).count(),
                    "sold_stock_count": sold_listings.count(),
                    "total_listed_kg": str(total_listed_kg),
                    "total_quantity_rescued_kg": str(rescued_kg),
                    "actual_gross_revenue": str(actual_gross.quantize(Decimal("0.01"))),
                    "actual_net_earnings": str(actual_net.quantize(Decimal("0.01"))),
                    "estimated_pipeline_revenue": str(
                        estimated_unsold_value.quantize(Decimal("0.01"))
                    ),
                    "pending_transactions": txns.exclude(
                        status__in=[Transaction.Status.COMPLETED, Transaction.Status.CANCELLED]
                    ).count(),
                },
                "rescue_opportunities": rescue_opportunities[:5],
                "charts": {
                    "stock_by_crop": [
                        {
                            "crop": row["crop_name"],
                            "kg": float(row["total_kg"] or 0),
                            "lots": row["lots"],
                        }
                        for row in stock_by_crop
                    ],
                    "urgency_distribution": [
                        {"level": k.capitalize(), "count": v}
                        for k, v in urgency_counts.items()
                    ],
                    "sales_over_time": [
                        {
                            "date": row["day"].isoformat() if row["day"] else "",
                            "gross": float(row["gross"] or 0),
                            "net": float(row["net"] or 0),
                        }
                        for row in sales_over_time
                    ],
                    "auction_performance": auction_perf,
                },
            }
        )


class BuyerDashboardView(APIView):
    permission_classes = [IsBuyer]

    def get(self, request):
        sync_auction_lifecycles()
        bids = Bid.objects.filter(buyer__user=request.user).select_related(
            "auction__stock_listing"
        )
        txns = Transaction.objects.filter(buyer__user=request.user).select_related(
            "stock_listing"
        )
        active_bids_count = bids.filter(auction__status=Auction.Status.LIVE).count()
        won_auctions_count = bids.filter(is_winning=True).count()
        total_spend = txns.exclude(status=Transaction.Status.CANCELLED).aggregate(
            total=Sum("gross_amount")
        )["total"] or Decimal("0.00")
        procured_kg = txns.exclude(status=Transaction.Status.CANCELLED).aggregate(
            total=Sum("quantity_kg")
        )["total"] or Decimal("0.00")

        spend_by_crop = list(
            txns.exclude(status=Transaction.Status.CANCELLED)
            .values("stock_listing__crop_name")
            .annotate(total_spend=Sum("gross_amount"), total_kg=Sum("quantity_kg"))
            .order_by("-total_spend")[:8]
        )

        buyer_profile = getattr(request.user, "buyer_profile", None)
        pref_terms = []
        if buyer_profile:
            pref_terms.extend([str(c).lower() for c in (buyer_profile.preferred_crops or []) if c])
            pref_terms.extend(
                [
                    r.crop_name.lower()
                    for r in buyer_profile.requirements.filter(is_active=True)
                ]
            )

        open_auctions = (
            Auction.objects.filter(
                status__in=[Auction.Status.LIVE, Auction.Status.SCHEDULED],
                stock_listing__is_flagged=False,
            )
            .select_related("stock_listing")
            .prefetch_related("stock_listing__analyses", "registrations")
            .order_by("end_time")[:20]
        )
        registered_ids = set()
        if buyer_profile:
            registered_ids = set(
                AuctionRegistration.objects.filter(
                    buyer=buyer_profile,
                    status=AuctionRegistration.Status.APPROVED,
                ).values_list("auction_id", flat=True)
            )

        opportunities = []
        for auc in open_auctions:
            crop_l = auc.stock_listing.crop_name.lower()
            is_pref = (
                any(t in crop_l or crop_l in t for t in pref_terms)
                if pref_terms
                else True
            )
            analyses = list(auc.stock_listing.analyses.all())
            latest = max(analyses, key=lambda a: a.created_at) if analyses else None
            opportunities.append(
                {
                    "auction_id": auc.id,
                    "stock_listing_id": auc.stock_listing_id,
                    "crop_name": auc.stock_listing.crop_name,
                    "quantity_in_kg": str(auc.stock_listing.quantity_in_kg),
                    "district": auc.stock_listing.district,
                    "state": auc.stock_listing.state,
                    "status": auc.status,
                    "status_display": auc.get_status_display(),
                    "starting_bid_per_kg": str(auc.starting_bid_per_kg),
                    "current_highest_bid_per_kg": str(auc.current_highest_bid_per_kg)
                    if auc.current_highest_bid_per_kg
                    else None,
                    "start_time": auc.start_time.isoformat(),
                    "registration_deadline": auc.registration_deadline.isoformat()
                    if auc.registration_deadline
                    else None,
                    "end_time": auc.end_time.isoformat(),
                    "is_registered": auc.id in registered_ids,
                    "urgency_level": latest.urgency_level if latest else None,
                    "unsold_risk_score": latest.unsold_risk_score if latest else None,
                    "is_preferred_crop": is_pref,
                }
            )
        opportunities.sort(
            key=lambda o: (o["is_preferred_crop"], o["unsold_risk_score"] or 0),
            reverse=True,
        )

        return Response(
            {
                "summary": {
                    "total_bids_placed": bids.count(),
                    "active_auctions_participating": bids.filter(
                        auction__status=Auction.Status.LIVE
                    )
                    .values("auction_id")
                    .distinct()
                    .count(),
                    "live_bids_count": active_bids_count,
                    "won_auctions_count": won_auctions_count,
                    "total_procured_kg": str(procured_kg),
                    "total_purchase_spend": str(total_spend.quantize(Decimal("0.01"))),
                    "active_orders": txns.exclude(
                        status__in=[Transaction.Status.COMPLETED, Transaction.Status.CANCELLED]
                    ).count(),
                },
                "auction_opportunities": opportunities[:6],
                "charts": {
                    "spend_by_crop": [
                        {
                            "crop": row["stock_listing__crop_name"],
                            "spend": float(row["total_spend"] or 0),
                            "kg": float(row["total_kg"] or 0),
                        }
                        for row in spend_by_crop
                    ]
                },
            }
        )


class AdminDashboardView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        users_qs = User.objects.all()
        listings_qs = StockListing.objects.all()
        auctions_qs = Auction.objects.all()
        txns_qs = Transaction.objects.all()

        setting, _ = PlatformSetting.objects.get_or_create(id=1)
        gmv = txns_qs.exclude(status=Transaction.Status.CANCELLED).aggregate(
            total=Sum("gross_amount")
        )["total"] or Decimal("0.00")
        rescued_kg = txns_qs.exclude(status=Transaction.Status.CANCELLED).aggregate(
            total=Sum("quantity_kg")
        )["total"] or Decimal("0.00")
        est_platform_fee = (
            gmv * Decimal(setting.platform_fee_percent) / Decimal("100")
        ).quantize(Decimal("0.01"))

        crop_breakdown = list(
            listings_qs.values("crop_name")
            .annotate(lots=Count("id"), total_kg=Sum("quantity_in_kg"))
            .order_by("-total_kg")[:8]
        )
        urgency_rows = list(
            StockAnalysis.objects.values("urgency_level").annotate(count=Count("id"))
        )

        return Response(
            {
                "summary": {
                    "total_users": users_qs.count(),
                    "farmers_count": users_qs.filter(role=User.Role.FARMER).count(),
                    "buyers_count": users_qs.filter(role=User.Role.BUYER).count(),
                    "suspended_users": users_qs.filter(is_suspended=True).count(),
                    "total_listings": listings_qs.count(),
                    "active_listings": listings_qs.filter(
                        status__in=[StockListing.Status.ACTIVE, StockListing.Status.UNDER_AUCTION]
                    ).count(),
                    "flagged_listings": listings_qs.filter(is_flagged=True).count(),
                    "live_auctions": auctions_qs.filter(status=Auction.Status.LIVE).count(),
                    "total_auctions": auctions_qs.count(),
                    "total_transactions": txns_qs.count(),
                    "total_quantity_sold_kg": str(rescued_kg),
                    "total_gmv": str(gmv.quantize(Decimal("0.01"))),
                    "estimated_platform_revenue": str(est_platform_fee),
                    "platform_fee_percent": str(setting.platform_fee_percent),
                },
                "charts": {
                    "crop_breakdown": [
                        {
                            "crop": r["crop_name"],
                            "lots": r["lots"],
                            "kg": float(r["total_kg"] or 0),
                        }
                        for r in crop_breakdown
                    ],
                    "urgency_distribution": [
                        {"level": r["urgency_level"].capitalize(), "count": r["count"]}
                        for r in urgency_rows
                    ],
                },
            }
        )


class AdminUsersManageView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        role = request.query_params.get("role")
        qs = User.objects.select_related("farmer_profile", "buyer_profile").all()
        if role in ("farmer", "buyer", "admin"):
            qs = qs.filter(role=role)
        return Response(UserSerializer(qs[:100], many=True).data)

    def patch(self, request):
        user_id = request.data.get("user_id")
        try:
            user_id_int = int(user_id)
        except (TypeError, ValueError):
            return Response(
                {"detail": "A valid integer user_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target = get_object_or_404(User, id=user_id_int)
        if target == request.user and request.data.get("is_suspended"):
            return Response(
                {"detail": "You cannot suspend your own admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if "is_suspended" in request.data:
            target.is_suspended = bool(request.data["is_suspended"])
            target.suspension_reason = request.data.get("suspension_reason", "")
        if "is_verified" in request.data:
            target.is_verified = bool(request.data["is_verified"])
        target.save()
        return Response(UserSerializer(target).data)


class AdminListingsModerateView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        qs = StockListing.objects.select_related(
            "farmer__user", "category"
        ).prefetch_related("images", "analyses", "auctions")
        flagged_only = request.query_params.get("flagged")
        if flagged_only == "true":
            qs = qs.filter(is_flagged=True)
        return Response(
            StockListingSerializer(qs[:100], many=True, context={"request": request}).data
        )

    def patch(self, request):
        listing_id = request.data.get("listing_id")
        try:
            listing_id_int = int(listing_id)
        except (TypeError, ValueError):
            return Response(
                {"detail": "A valid integer listing_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        listing = get_object_or_404(StockListing, id=listing_id_int)
        if "is_flagged" in request.data:
            listing.is_flagged = bool(request.data["is_flagged"])
            listing.flag_reason = request.data.get("flag_reason", "")
        if "status" in request.data:
            new_status = request.data["status"]
            if new_status not in StockListing.Status.values:
                return Response(
                    {"detail": f"Invalid listing status '{new_status}'."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            listing.status = new_status
        listing.save()
        return Response(
            StockListingSerializer(listing, context={"request": request}).data
        )


class AdminAuctionsMonitorView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        qs = Auction.objects.select_related(
            "stock_listing", "stock_listing__farmer__user", "farmer__user", "winning_bid__buyer", "transaction"
        ).prefetch_related("stock_listing__images", "stock_listing__analyses")
        return Response(
            AuctionSerializer(qs[:100], many=True, context={"request": request}).data
        )


class AdminTransactionsMonitorView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        qs = Transaction.objects.select_related("farmer__user", "buyer__user", "stock_listing", "delivery")
        return Response(TransactionSerializer(qs[:100], many=True).data)
