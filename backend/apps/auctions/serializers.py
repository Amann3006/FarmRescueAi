from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from apps.stock.models import StockListing

from .models import Auction, Bid


class BidSerializer(serializers.ModelSerializer):
    buyer_id = serializers.IntegerField(source="buyer.id", read_only=True)
    buyer_name = serializers.CharField(source="buyer.business_name", read_only=True)
    buyer_type = serializers.CharField(
        source="buyer.get_buyer_type_display", read_only=True
    )
    buyer_city = serializers.CharField(source="buyer.city", read_only=True)

    class Meta:
        model = Bid
        fields = [
            "id",
            "auction",
            "buyer_id",
            "buyer_name",
            "buyer_type",
            "buyer_city",
            "amount_per_kg",
            "total_amount",
            "notes",
            "is_winning",
            "created_at",
        ]
        read_only_fields = fields


class AuctionSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    stock_summary = serializers.SerializerMethodField()
    winning_buyer_name = serializers.SerializerMethodField()
    transaction_id = serializers.SerializerMethodField()

    class Meta:
        model = Auction
        fields = [
            "id",
            "stock_listing",
            "stock_summary",
            "starting_bid_per_kg",
            "minimum_acceptable_bid_per_kg",
            "min_bid_increment",
            "current_highest_bid_per_kg",
            "bid_count",
            "start_time",
            "end_time",
            "status",
            "status_display",
            "winning_bid",
            "winning_buyer_name",
            "transaction_id",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "current_highest_bid_per_kg",
            "bid_count",
            "status",
            "winning_bid",
            "created_at",
            "updated_at",
        ]

    def get_stock_summary(self, obj):
        s = obj.stock_listing
        request = self.context.get("request")
        primary = s.images.filter(is_primary=True).first() or s.images.first()
        primary_url = ""
        if primary and primary.image:
            primary_url = (
                request.build_absolute_uri(primary.image.url)
                if request
                else primary.image.url
            )
        latest_analysis = s.analyses.order_by("-created_at").first()
        return {
            "id": s.id,
            "crop_name": s.crop_name,
            "quantity": str(s.quantity),
            "unit": s.unit,
            "quantity_in_kg": str(s.quantity_in_kg),
            "quality_grade": s.quality_grade,
            "quality_grade_display": s.get_quality_grade_display(),
            "district": s.district,
            "state": s.state,
            "harvest_date": s.harvest_date.isoformat(),
            "farmer_id": s.farmer_id,
            "farmer_name": s.farmer.user.full_name,
            "primary_image": primary_url or None,
            "urgency_level": latest_analysis.urgency_level if latest_analysis else None,
        }

    def get_winning_buyer_name(self, obj):
        if obj.winning_bid:
            return obj.winning_bid.buyer.business_name
        return None

    def get_transaction_id(self, obj):
        if hasattr(obj, "transaction") and obj.transaction:
            return obj.transaction.id
        return None


class AuctionCreateSerializer(serializers.Serializer):
    stock_listing = serializers.PrimaryKeyRelatedField(
        queryset=StockListing.objects.all()
    )
    starting_bid_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.50")
    )
    minimum_acceptable_bid_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.50")
    )
    min_bid_increment = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=Decimal("0.10"),
        required=False,
        default=Decimal("0.50"),
    )
    start_time = serializers.DateTimeField(required=False)
    end_time = serializers.DateTimeField()

    def validate(self, attrs):
        start_time = attrs.get("start_time") or timezone.now()
        end_time = attrs["end_time"]
        if end_time <= start_time:
            raise serializers.ValidationError(
                {"end_time": "Auction end time must be after start time."}
            )
        if end_time <= timezone.now():
            raise serializers.ValidationError(
                {"end_time": "Auction end time must be in the future."}
            )
        attrs["start_time"] = start_time
        return attrs


class PlaceBidSerializer(serializers.Serializer):
    amount_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.50")
    )
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
