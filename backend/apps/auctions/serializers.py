from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from apps.stock.models import StockListing

from .models import Auction, AuctionRegistration, Bid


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


class AuctionRegistrationSerializer(serializers.ModelSerializer):
    buyer_id = serializers.IntegerField(source="buyer.id", read_only=True)
    buyer_name = serializers.CharField(source="buyer.business_name", read_only=True)
    buyer_type = serializers.CharField(
        source="buyer.get_buyer_type_display", read_only=True
    )
    buyer_city = serializers.CharField(source="buyer.city", read_only=True)
    verified_business = serializers.BooleanField(
        source="buyer.verified_business", read_only=True
    )

    class Meta:
        model = AuctionRegistration
        fields = [
            "id",
            "auction",
            "buyer_id",
            "buyer_name",
            "buyer_type",
            "buyer_city",
            "verified_business",
            "status",
            "notes",
            "registered_at",
        ]
        read_only_fields = fields


class AuctionSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    stock_summary = serializers.SerializerMethodField()
    winning_buyer_name = serializers.SerializerMethodField()
    winning_bid_amount_per_kg = serializers.SerializerMethodField()
    winning_bid_total_amount = serializers.SerializerMethodField()
    transaction_id = serializers.SerializerMethodField()
    registrations_count = serializers.SerializerMethodField()
    is_registered = serializers.SerializerMethodField()
    can_register = serializers.SerializerMethodField()
    highest_eligible_bid_id = serializers.SerializerMethodField()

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
            "registration_deadline",
            "end_time",
            "require_verified_buyer",
            "status",
            "status_display",
            "winning_bid",
            "winning_buyer_name",
            "winning_bid_amount_per_kg",
            "winning_bid_total_amount",
            "highest_eligible_bid_id",
            "registrations_count",
            "is_registered",
            "can_register",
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
        images = list(s.images.all())
        primary = next((img for img in images if img.is_primary), None) or (
            images[0] if images else None
        )
        primary_url = ""
        if primary and primary.image:
            primary_url = (
                request.build_absolute_uri(primary.image.url)
                if request
                else primary.image.url
            )
        analyses = list(s.analyses.all())
        latest_analysis = max(analyses, key=lambda a: a.created_at) if analyses else None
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

    def get_winning_bid_amount_per_kg(self, obj):
        if obj.winning_bid:
            return str(obj.winning_bid.amount_per_kg)
        return None

    def get_winning_bid_total_amount(self, obj):
        if obj.winning_bid:
            return str(obj.winning_bid.total_amount)
        return None

    def get_transaction_id(self, obj):
        if hasattr(obj, "transaction") and obj.transaction:
            return obj.transaction.id
        return None

    def get_registrations_count(self, obj):
        regs = [
            r
            for r in obj.registrations.all()
            if r.status == AuctionRegistration.Status.APPROVED
        ]
        return len(regs)

    def get_is_registered(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        buyer_profile = getattr(request.user, "buyer_profile", None)
        if not buyer_profile:
            return False
        return any(
            r.buyer_id == buyer_profile.id
            and r.status == AuctionRegistration.Status.APPROVED
            for r in obj.registrations.all()
        )

    def get_can_register(self, obj):
        if obj.status not in (Auction.Status.SCHEDULED, Auction.Status.LIVE):
            return False
        now = timezone.now()
        if now >= obj.end_time:
            return False
        if obj.registration_deadline and now > obj.registration_deadline:
            return False
        return True

    def get_highest_eligible_bid_id(self, obj):
        highest = obj.get_highest_eligible_bid()
        return highest.id if highest else None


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
    registration_deadline = serializers.DateTimeField(required=False, allow_null=True)
    end_time = serializers.DateTimeField()
    require_verified_buyer = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        now = timezone.now()
        start_time = attrs.get("start_time") or now
        end_time = attrs["end_time"]
        reg_deadline = attrs.get("registration_deadline") or end_time

        if end_time <= start_time:
            raise serializers.ValidationError(
                {"end_time": "Auction end time must be after start time."}
            )
        if end_time <= now:
            raise serializers.ValidationError(
                {"end_time": "Auction end time must be in the future."}
            )
        if reg_deadline > end_time:
            raise serializers.ValidationError(
                {
                    "registration_deadline": "Registration deadline cannot be after auction end time."
                }
            )
        if reg_deadline <= now:
            raise serializers.ValidationError(
                {
                    "registration_deadline": "Registration deadline must be in the future."
                }
            )
        attrs["start_time"] = start_time
        attrs["registration_deadline"] = reg_deadline
        return attrs


class AuctionRegistrationCreateSerializer(serializers.Serializer):
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PlaceBidSerializer(serializers.Serializer):
    amount_per_kg = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.50")
    )
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
