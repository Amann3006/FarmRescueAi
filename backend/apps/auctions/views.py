from decimal import Decimal
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from apps.accounts.permissions import IsBuyer, IsFarmer
from apps.buyers.models import BuyerProfile
from apps.notifications.models import Notification, create_notification
from apps.stock.models import StockListing
from apps.transactions.models import Delivery, Transaction
from apps.transactions.serializers import TransactionSerializer

from .models import Auction, Bid
from .serializers import (
    AuctionCreateSerializer,
    AuctionSerializer,
    BidSerializer,
    PlaceBidSerializer,
)

logger = logging.getLogger(__name__)


def _broadcast_auction_event(auction_id: int, event_type: str, payload: dict):
    try:
        layer = get_channel_layer()
        if layer is not None:
            async_to_sync(layer.group_send)(
                f"auction_{auction_id}",
                {
                    "type": "auction_update",
                    "payload": {"event": event_type, **payload},
                },
            )
    except Exception as exc:
        logger.warning("WebSocket broadcast skipped: %s", exc)


class BidRateThrottle(UserRateThrottle):
    scope = "bid"


class AuctionViewSet(viewsets.ModelViewSet):
    serializer_class = AuctionSerializer
    filterset_fields = ["status"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "bids"):
            return [permissions.AllowAny()]
        if self.action == "create":
            return [IsFarmer()]
        if self.action == "bid":
            return [IsBuyer()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        qs = Auction.objects.select_related(
            "stock_listing", "stock_listing__farmer__user", "farmer__user", "winning_bid__buyer"
        ).prefetch_related("stock_listing__images", "stock_listing__analyses")
        mine = self.request.query_params.get("mine")
        user = self.request.user
        if mine == "true" and user.is_authenticated:
            if user.role == "farmer":
                return qs.filter(farmer__user=user)
            if user.role == "buyer":
                return qs.filter(bids__buyer__user=user).distinct()
        return qs

    def list(self, request, *args, **kwargs):
        # Sync expired live auctions cleanly
        now = timezone.now()
        Auction.objects.filter(
            status=Auction.Status.SCHEDULED, start_time__lte=now
        ).update(status=Auction.Status.LIVE)
        Auction.objects.filter(
            status=Auction.Status.LIVE, end_time__lte=now
        ).update(status=Auction.Status.CLOSED)
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.sync_time_status()
        data = self.get_serializer(instance).data
        data["bids"] = BidSerializer(instance.bids.all()[:50], many=True).data
        return Response(data)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = AuctionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        listing = StockListing.objects.select_for_update().get(
            id=data["stock_listing"].id
        )
        if listing.farmer.user != request.user:
            raise PermissionDenied("You can only create auctions for your own stock.")
        if listing.status not in (
            StockListing.Status.ACTIVE,
            StockListing.Status.DRAFT,
        ):
            raise ValidationError(
                "Only active or draft listings can be put into an auction."
            )
        if listing.auctions.filter(
            status__in=[Auction.Status.SCHEDULED, Auction.Status.LIVE]
        ).exists():
            raise ValidationError("An active auction already exists for this stock.")

        now = timezone.now()
        initial_status = (
            Auction.Status.SCHEDULED
            if data["start_time"] > now
            else Auction.Status.LIVE
        )

        auction = Auction.objects.create(
            stock_listing=listing,
            farmer=listing.farmer,
            starting_bid_per_kg=data["starting_bid_per_kg"],
            minimum_acceptable_bid_per_kg=data["minimum_acceptable_bid_per_kg"],
            min_bid_increment=data["min_bid_increment"],
            start_time=data["start_time"],
            end_time=data["end_time"],
            status=initial_status,
        )
        listing.status = StockListing.Status.UNDER_AUCTION
        listing.save(update_fields=["status", "updated_at"])

        return Response(
            AuctionSerializer(auction, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["post"],
        url_path="bid",
        throttle_classes=[BidRateThrottle],
    )
    @transaction.atomic
    def bid(self, request, pk=None):
        buyer_profile = getattr(request.user, "buyer_profile", None)
        if not buyer_profile:
            raise PermissionDenied("Buyer profile required to place bids.")

        serializer = PlaceBidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        amount_per_kg = serializer.validated_data["amount_per_kg"]
        notes = serializer.validated_data["notes"]

        auction = Auction.objects.select_for_update().select_related(
            "stock_listing", "farmer__user"
        ).get(pk=pk)
        auction.sync_time_status()

        if auction.status != Auction.Status.LIVE:
            return Response(
                {
                    "detail": f"Bidding is closed for this auction (current status: {auction.get_status_display()})."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        if now < auction.start_time or now >= auction.end_time:
            raise ValidationError("Auction is outside its active bidding window.")

        if auction.farmer.user == request.user:
            raise PermissionDenied("Farmers cannot bid on their own auction.")

        min_permitted = max(
            auction.starting_bid_per_kg, auction.minimum_acceptable_bid_per_kg
        )
        if auction.current_highest_bid_per_kg is None:
            if amount_per_kg < min_permitted:
                raise ValidationError(
                    {
                        "amount_per_kg": f"First bid must be at least ₹{min_permitted}/kg."
                    }
                )
        else:
            required_next = auction.current_highest_bid_per_kg + auction.min_bid_increment
            if amount_per_kg < required_next:
                raise ValidationError(
                    {
                        "amount_per_kg": (
                            f"Bid must be at least ₹{required_next}/kg "
                            f"(current highest ₹{auction.current_highest_bid_per_kg} + increment ₹{auction.min_bid_increment})."
                        )
                    }
                )

        previous_top_bid = auction.bids.select_related("buyer__user").first()

        # Backend computes exact total_amount using Decimal
        total_amount = (
            Decimal(amount_per_kg) * Decimal(auction.stock_listing.quantity_in_kg)
        ).quantize(Decimal("0.01"))

        bid_obj = Bid.objects.create(
            auction=auction,
            buyer=buyer_profile,
            amount_per_kg=amount_per_kg,
            total_amount=total_amount,
            notes=notes,
        )
        auction.current_highest_bid_per_kg = amount_per_kg
        auction.bid_count = auction.bid_count + 1
        auction.save(
            update_fields=["current_highest_bid_per_kg", "bid_count", "updated_at"]
        )

        # Notify farmer
        create_notification(
            user=auction.farmer.user,
            notification_type=Notification.NotificationType.NEW_BID,
            title=f"New bid ₹{amount_per_kg}/kg on {auction.stock_listing.crop_name}",
            message=(
                f"{buyer_profile.business_name} bid ₹{amount_per_kg}/kg "
                f"(Total ₹{total_amount}) for {auction.stock_listing.quantity_in_kg} kg."
            ),
            action_url=f"/auctions/{auction.id}",
        )

        # Notify outbid buyer if different
        if previous_top_bid and previous_top_bid.buyer_id != buyer_profile.id:
            create_notification(
                user=previous_top_bid.buyer.user,
                notification_type=Notification.NotificationType.OUTBID,
                title=f"You were outbid on {auction.stock_listing.crop_name}",
                message=(
                    f"A competing bid of ₹{amount_per_kg}/kg is now leading on Auction #{auction.id}."
                ),
                action_url=f"/auctions/{auction.id}",
            )

        bid_data = BidSerializer(bid_obj).data
        _broadcast_auction_event(
            auction.id,
            "new_bid",
            {
                "auction_id": auction.id,
                "current_highest_bid_per_kg": str(auction.current_highest_bid_per_kg),
                "bid_count": auction.bid_count,
                "latest_bid": bid_data,
            },
        )
        return Response(bid_data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"], url_path="bids")
    def bids(self, request, pk=None):
        auction = self.get_object()
        return Response(BidSerializer(auction.bids.all(), many=True).data)

    @action(detail=True, methods=["post"], url_path="close")
    @transaction.atomic
    def close(self, request, pk=None):
        auction = Auction.objects.select_for_update().get(pk=pk)
        if (
            request.user.role != "admin"
            and auction.farmer.user != request.user
        ):
            raise PermissionDenied("Only the owning farmer or admin can close this auction.")
        if auction.status in (Auction.Status.ACCEPTED, Auction.Status.CANCELLED):
            raise ValidationError("Auction is already finalized.")
        auction.status = Auction.Status.CLOSED
        auction.save(update_fields=["status", "updated_at"])
        _broadcast_auction_event(
            auction.id,
            "auction_closed",
            {"auction_id": auction.id, "status": auction.status},
        )
        return Response(AuctionSerializer(auction, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="accept-bid")
    @transaction.atomic
    def accept_bid(self, request, pk=None):
        auction = Auction.objects.select_for_update().select_related(
            "stock_listing", "farmer__user"
        ).get(pk=pk)
        if (
            request.user.role != "admin"
            and auction.farmer.user != request.user
        ):
            raise PermissionDenied("Only the owning farmer can accept a bid.")
        if auction.status == Auction.Status.ACCEPTED or hasattr(auction, "transaction"):
            raise ValidationError("A winning bid has already been accepted for this auction.")
        if auction.status == Auction.Status.CANCELLED:
            raise ValidationError("Cancelled auctions cannot accept bids.")

        bid_id = request.data.get("bid_id")
        if bid_id:
            bid_obj = auction.bids.select_related("buyer__user").filter(id=bid_id).first()
            if not bid_obj:
                raise ValidationError("Selected bid does not belong to this auction.")
        else:
            bid_obj = auction.bids.select_related("buyer__user").first()
            if not bid_obj:
                raise ValidationError("There are no bids on this auction to accept.")

        if bid_obj.amount_per_kg < auction.minimum_acceptable_bid_per_kg:
            raise ValidationError(
                f"Bid ₹{bid_obj.amount_per_kg}/kg is below minimum acceptable price ₹{auction.minimum_acceptable_bid_per_kg}/kg."
            )

        bid_obj.is_winning = True
        bid_obj.save(update_fields=["is_winning"])

        auction.status = Auction.Status.ACCEPTED
        auction.winning_bid = bid_obj
        auction.save(update_fields=["status", "winning_bid", "updated_at"])

        listing = auction.stock_listing
        listing.status = StockListing.Status.SOLD
        listing.save(update_fields=["status", "updated_at"])

        txn = Transaction.objects.create(
            farmer=auction.farmer,
            buyer=bid_obj.buyer,
            stock_listing=listing,
            auction=auction,
            winning_bid=bid_obj,
            quantity_kg=listing.quantity_in_kg,
            agreed_price_per_kg=bid_obj.amount_per_kg,
            gross_amount=bid_obj.total_amount,
            pickup_date=listing.preferred_pickup_date,
            delivery_address=f"{bid_obj.buyer.city}, {bid_obj.buyer.district}, {bid_obj.buyer.state}",
            status=Transaction.Status.BID_ACCEPTED,
        )
        Delivery.objects.create(transaction=txn)

        create_notification(
            user=bid_obj.buyer.user,
            notification_type=Notification.NotificationType.AUCTION_WON,
            title=f"You won Auction #{auction.id} for {listing.crop_name}!",
            message=(
                f"Your bid of ₹{bid_obj.amount_per_kg}/kg (Total ₹{bid_obj.total_amount}) "
                f"was accepted by {auction.farmer.user.full_name}. Reference: {txn.reference_code}."
            ),
            action_url="/buyer/purchases",
        )

        _broadcast_auction_event(
            auction.id,
            "bid_accepted",
            {
                "auction_id": auction.id,
                "status": auction.status,
                "winning_bid_id": bid_obj.id,
                "transaction_id": txn.id,
            },
        )

        return Response(
            {
                "auction": AuctionSerializer(auction, context={"request": request}).data,
                "transaction": TransactionSerializer(txn).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="my-bids", permission_classes=[IsBuyer])
    def my_bids(self, request):
        bids = (
            Bid.objects.filter(buyer__user=request.user)
            .select_related("auction__stock_listing", "buyer")
            .order_by("-created_at")
        )
        results = []
        for b in bids:
            results.append(
                {
                    **BidSerializer(b).data,
                    "auction_status": b.auction.status,
                    "auction_end_time": b.auction.end_time.isoformat(),
                    "current_highest_bid_per_kg": str(
                        b.auction.current_highest_bid_per_kg or b.amount_per_kg
                    ),
                    "crop_name": b.auction.stock_listing.crop_name,
                    "quantity_in_kg": str(b.auction.stock_listing.quantity_in_kg),
                }
            )
        return Response(results)
