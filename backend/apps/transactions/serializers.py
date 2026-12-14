from rest_framework import serializers

from .models import Delivery, Transaction


class DeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = Delivery
        fields = [
            "id",
            "transporter_name",
            "vehicle_number",
            "driver_phone",
            "pickup_window",
            "estimated_arrival",
            "tracking_note",
            "updated_at",
        ]


class TransactionSerializer(serializers.ModelSerializer):
    farmer_id = serializers.IntegerField(source="farmer.id", read_only=True)
    farmer_name = serializers.CharField(source="farmer.user.full_name", read_only=True)
    buyer_id = serializers.IntegerField(source="buyer.id", read_only=True)
    buyer_name = serializers.CharField(source="buyer.business_name", read_only=True)
    crop_name = serializers.CharField(source="stock_listing.crop_name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    delivery = DeliverySerializer(read_only=True)

    class Meta:
        model = Transaction
        fields = [
            "id",
            "reference_code",
            "farmer_id",
            "farmer_name",
            "buyer_id",
            "buyer_name",
            "stock_listing",
            "crop_name",
            "auction",
            "winning_bid",
            "quantity_kg",
            "agreed_price_per_kg",
            "gross_amount",
            "transport_expense",
            "other_expenses",
            "net_estimated_earnings",
            "pickup_date",
            "delivery_address",
            "status",
            "status_display",
            "notes",
            "delivery",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class TransactionStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Transaction.Status.choices, required=False)
    transport_expense = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, min_value=0
    )
    other_expenses = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, min_value=0
    )
    pickup_date = serializers.DateField(required=False, allow_null=True)
    delivery_address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    transporter_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    vehicle_number = serializers.CharField(max_length=40, required=False, allow_blank=True)
    driver_phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    pickup_window = serializers.CharField(max_length=120, required=False, allow_blank=True)
    tracking_note = serializers.CharField(required=False, allow_blank=True)
