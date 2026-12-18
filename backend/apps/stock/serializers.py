from rest_framework import serializers

from .models import CropCategory, StockImage, StockListing


class CropCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CropCategory
        fields = [
            "id",
            "name",
            "slug",
            "perishability_tier",
            "typical_storage_guidance",
        ]


class StockImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = StockImage
        fields = ["id", "image", "image_url", "caption", "is_primary", "uploaded_at"]
        read_only_fields = ["id", "image_url", "uploaded_at"]

    def get_image_url(self, obj):
        request = self.context.get("request")
        if obj.image:
            url = obj.image.url
            return request.build_absolute_uri(url) if request else url
        return ""


class StockListingSerializer(serializers.ModelSerializer):
    farmer_id = serializers.IntegerField(source="farmer.id", read_only=True)
    farmer_name = serializers.CharField(
        source="farmer.user.full_name", read_only=True
    )
    farmer_phone = serializers.SerializerMethodField()
    farm_name = serializers.CharField(source="farm.name", read_only=True, default=None)
    category_name = serializers.CharField(
        source="category.name", read_only=True, default=None
    )
    quality_grade_display = serializers.CharField(
        source="get_quality_grade_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    images = StockImageSerializer(many=True, read_only=True)
    latest_analysis = serializers.SerializerMethodField()
    active_auction_id = serializers.SerializerMethodField()

    class Meta:
        model = StockListing
        fields = [
            "id",
            "farmer_id",
            "farmer_name",
            "farmer_phone",
            "farm",
            "farm_name",
            "crop_name",
            "category",
            "category_name",
            "quantity",
            "unit",
            "quantity_in_kg",
            "quality_grade",
            "quality_grade_display",
            "harvest_date",
            "preferred_pickup_date",
            "location_name",
            "district",
            "state",
            "latitude",
            "longitude",
            "expected_price_per_kg",
            "minimum_acceptable_price",
            "storage_conditions",
            "storage_temperature_c",
            "storage_humidity_pct",
            "description",
            "contact_preference",
            "status",
            "status_display",
            "is_flagged",
            "flag_reason",
            "images",
            "latest_analysis",
            "active_auction_id",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "farmer_id",
            "farmer_name",
            "farmer_phone",
            "quantity_in_kg",
            "is_flagged",
            "flag_reason",
            "created_at",
            "updated_at",
        ]

    def get_farmer_phone(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return ""
        if obj.contact_preference == StockListing.ContactPreference.PLATFORM_ONLY:
            return ""
        return obj.farmer.user.phone

    def get_latest_analysis(self, obj):
        if hasattr(obj, "analyses"):
            analyses = list(obj.analyses.all())
            latest = max(analyses, key=lambda a: a.created_at) if analyses else None
            if latest:
                from apps.ai_engine.serializers import StockAnalysisSerializer

                return StockAnalysisSerializer(latest).data
        return None

    def get_active_auction_id(self, obj):
        if hasattr(obj, "auctions"):
            active_statuses = {"scheduled", "live", "closed"}
            eligible = [a for a in obj.auctions.all() if a.status in active_statuses]
            auction = max(eligible, key=lambda a: a.created_at) if eligible else None
            return auction.id if auction else None
        return None

    def validate(self, attrs):
        qty = attrs.get(
            "quantity", self.instance.quantity if self.instance else None
        )
        if qty is not None and qty <= 0:
            raise serializers.ValidationError({"quantity": "Quantity must be positive."})

        expected = attrs.get(
            "expected_price_per_kg",
            self.instance.expected_price_per_kg if self.instance else None,
        )
        minimum = attrs.get(
            "minimum_acceptable_price",
            self.instance.minimum_acceptable_price if self.instance else None,
        )
        if expected is not None and expected <= 0:
            raise serializers.ValidationError(
                {"expected_price_per_kg": "Expected price must be greater than zero."}
            )
        if minimum is not None and minimum <= 0:
            raise serializers.ValidationError(
                {"minimum_acceptable_price": "Minimum price must be greater than zero."}
            )
        if expected is not None and minimum is not None and minimum > expected:
            raise serializers.ValidationError(
                {
                    "minimum_acceptable_price": "Minimum acceptable price cannot exceed expected price."
                }
            )
        return attrs
