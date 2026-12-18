from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.accounts.permissions import IsActiveNonSuspended
from apps.notifications.models import Notification, create_notification

from .models import Delivery, Transaction
from .serializers import TransactionSerializer, TransactionStatusUpdateSerializer


class TransactionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = TransactionSerializer
    permission_classes = [IsActiveNonSuspended]
    filterset_fields = ["status"]
    search_fields = ["reference_code", "stock_listing__crop_name", "buyer__business_name"]

    def get_queryset(self):
        user = self.request.user
        qs = Transaction.objects.select_related(
            "farmer__user", "buyer__user", "stock_listing", "delivery"
        )
        if user.role == "admin" or user.is_staff:
            return qs
        if user.role == "farmer":
            return qs.filter(farmer__user=user)
        if user.role == "buyer":
            return qs.filter(buyer__user=user)
        return qs.none()

    @action(detail=True, methods=["patch"], url_path="status")
    def update_status(self, request, pk=None):
        txn = self.get_object()
        user = request.user
        is_owner_farmer = txn.farmer.user == user
        is_owner_buyer = txn.buyer.user == user
        is_admin = user.role == "admin" or user.is_staff
        if not (is_owner_farmer or is_owner_buyer or is_admin):
            raise PermissionDenied("Not authorized to update this transaction.")

        serializer = TransactionStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        new_status = data.get("status")
        if new_status and new_status != txn.status:
            if (
                txn.status in (Transaction.Status.CANCELLED, Transaction.Status.COMPLETED)
                and not is_admin
            ):
                raise ValidationError(
                    f"{txn.get_status_display()} transactions cannot be modified."
                )
            if new_status == Transaction.Status.COMPLETED and not (is_owner_farmer or is_admin):
                raise PermissionDenied("Only the farmer or admin can mark a transaction completed.")
            if new_status == Transaction.Status.CANCELLED and not is_admin:
                raise PermissionDenied("Only an administrator can cancel a finalized transaction.")
            txn.status = new_status

        for field in (
            "transport_expense",
            "other_expenses",
            "pickup_date",
            "delivery_address",
            "notes",
        ):
            if field in data:
                setattr(txn, field, data[field])
        txn.save()

        delivery, _ = Delivery.objects.get_or_create(transaction=txn)
        for d_field in (
            "transporter_name",
            "vehicle_number",
            "driver_phone",
            "pickup_window",
            "tracking_note",
        ):
            if d_field in data:
                setattr(delivery, d_field, data[d_field])
        delivery.save()
        txn.refresh_from_db()

        other_user = txn.buyer.user if is_owner_farmer else txn.farmer.user
        create_notification(
            user=other_user,
            notification_type=Notification.NotificationType.TRANSACTION_UPDATE,
            title=f"Order {txn.reference_code} updated to {txn.get_status_display()}",
            message=(
                f"{txn.stock_listing.crop_name} ({txn.quantity_kg} kg) status is now "
                f"{txn.get_status_display()}."
            ),
            action_url="/farmer/transactions"
            if other_user.role == "farmer"
            else "/buyer/purchases",
        )
        return Response(TransactionSerializer(txn).data)
