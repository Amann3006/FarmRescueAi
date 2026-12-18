from rest_framework import serializers

from .models import BuyerRequirement


class BuyerRequirementSerializer(serializers.ModelSerializer):
    preferred_quality_display = serializers.CharField(
        source="get_preferred_quality_display", read_only=True
    )
    buyer_name = serializers.CharField(source="buyer.business_name", read_only=True)

    class Meta:
        model = BuyerRequirement
        fields = [
            "id",
            "buyer_name",
            "crop_name",
            "min_quantity_kg",
            "max_quantity_kg",
            "preferred_quality",
            "preferred_quality_display",
            "max_price_per_kg",
            "preferred_districts",
            "notes",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "buyer_name", "created_at", "updated_at"]

    def validate(self, attrs):
        min_q = attrs.get(
            "min_quantity_kg",
            self.instance.min_quantity_kg if self.instance else None,
        )
        max_q = attrs.get(
            "max_quantity_kg",
            self.instance.max_quantity_kg if self.instance else None,
        )
        max_price = attrs.get(
            "max_price_per_kg",
            self.instance.max_price_per_kg if self.instance else None,
        )
        if min_q is not None and min_q <= 0:
            raise serializers.ValidationError(
                {"min_quantity_kg": "Minimum quantity must be greater than zero."}
            )
        if max_q is not None and max_q <= 0:
            raise serializers.ValidationError(
                {"max_quantity_kg": "Maximum quantity must be greater than zero."}
            )
        if min_q is not None and max_q is not None and min_q > max_q:
            raise serializers.ValidationError(
                {"max_quantity_kg": "Max quantity must be greater than or equal to min quantity."}
            )
        if max_price is not None and max_price <= 0:
            raise serializers.ValidationError(
                {"max_price_per_kg": "Target ceiling price must be greater than zero."}
            )
        return attrs
