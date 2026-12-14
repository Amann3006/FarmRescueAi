from rest_framework import serializers

from apps.buyers.models import BuyerProfile

from .models import BuyerMatch


class BuyerMatchSerializer(serializers.ModelSerializer):
    buyer_id = serializers.IntegerField(source="buyer.id", read_only=True)
    buyer_name = serializers.CharField(source="buyer.business_name", read_only=True)
    buyer_type = serializers.CharField(source="buyer.buyer_type", read_only=True)
    buyer_type_display = serializers.CharField(
        source="buyer.get_buyer_type_display", read_only=True
    )
    buyer_city = serializers.CharField(source="buyer.city", read_only=True)
    buyer_district = serializers.CharField(source="buyer.district", read_only=True)
    buyer_state = serializers.CharField(source="buyer.state", read_only=True)
    quantity_range_label = serializers.SerializerMethodField()

    class Meta:
        model = BuyerMatch
        fields = [
            "id",
            "stock_listing",
            "buyer_id",
            "buyer_name",
            "buyer_type",
            "buyer_type_display",
            "buyer_city",
            "buyer_district",
            "buyer_state",
            "match_score",
            "reasons",
            "quantity_range_label",
            "created_at",
        ]

    def get_quantity_range_label(self, obj):
        return f"{obj.buyer.min_order_kg} – {obj.buyer.max_order_kg} kg"


class PublicBuyerDirectorySerializer(serializers.ModelSerializer):
    buyer_type_display = serializers.CharField(
        source="get_buyer_type_display", read_only=True
    )

    class Meta:
        model = BuyerProfile
        fields = [
            "id",
            "business_name",
            "buyer_type",
            "buyer_type_display",
            "city",
            "district",
            "state",
            "preferred_crops",
            "min_order_kg",
            "max_order_kg",
            "verified_business",
        ]
