from django.db.models import Q
from django_filters import rest_framework as filters
from rest_framework import parsers, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.accounts.permissions import IsActiveNonSuspended, IsAdminUserRole, IsFarmer
from apps.farmers.models import FarmerProfile

from .models import CropCategory, StockImage, StockListing
from .serializers import (
    CropCategorySerializer,
    StockImageSerializer,
    StockListingSerializer,
)


class StockListingFilter(filters.FilterSet):
    crop = filters.CharFilter(field_name="crop_name", lookup_expr="icontains")
    district = filters.CharFilter(field_name="district", lookup_expr="icontains")
    state = filters.CharFilter(field_name="state", lookup_expr="icontains")
    min_qty = filters.NumberFilter(field_name="quantity_in_kg", lookup_expr="gte")
    max_qty = filters.NumberFilter(field_name="quantity_in_kg", lookup_expr="lte")
    max_price = filters.NumberFilter(
        field_name="expected_price_per_kg", lookup_expr="lte"
    )
    min_price = filters.NumberFilter(
        field_name="expected_price_per_kg", lookup_expr="gte"
    )

    class Meta:
        model = StockListing
        fields = [
            "category",
            "quality_grade",
            "status",
            "crop",
            "district",
            "state",
            "min_qty",
            "max_qty",
            "min_price",
            "max_price",
        ]


class CropCategoryViewSet(viewsets.ModelViewSet):
    queryset = CropCategory.objects.all()
    serializer_class = CropCategorySerializer
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsAdminUserRole()]


class StockListingViewSet(viewsets.ModelViewSet):
    serializer_class = StockListingSerializer
    filterset_class = StockListingFilter
    search_fields = ["crop_name", "district", "location_name", "state", "description"]
    ordering_fields = [
        "created_at",
        "harvest_date",
        "expected_price_per_kg",
        "quantity_in_kg",
    ]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsActiveNonSuspended()]

    def get_queryset(self):
        user = self.request.user
        qs = StockListing.objects.select_related(
            "farmer__user", "farm", "category"
        ).prefetch_related("images", "analyses", "auctions")

        mine = self.request.query_params.get("mine")
        if mine == "true" and user.is_authenticated and user.role == "farmer":
            return qs.filter(farmer__user=user)

        if user.is_authenticated and (user.role == "admin" or user.is_staff):
            return qs

        if self.action in ("update", "partial_update", "destroy", "upload_image", "delete_image"):
            if user.is_authenticated and user.role == "farmer":
                return qs.filter(farmer__user=user)
            return qs.none()

        # Public & buyer view: show active / under_auction, plus own drafts if farmer
        public_filter = Q(
            status__in=[StockListing.Status.ACTIVE, StockListing.Status.UNDER_AUCTION],
            is_flagged=False,
        )
        if user.is_authenticated and user.role == "farmer":
            public_filter |= Q(farmer__user=user)
        return qs.filter(public_filter)

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != "farmer":
            raise PermissionDenied("Only farmers can create stock listings.")
        if user.is_suspended:
            raise PermissionDenied("Suspended accounts cannot create listings.")
        profile, _ = FarmerProfile.objects.get_or_create(
            user=user, defaults={"district": "Pune", "state": "Maharashtra"}
        )
        farm = serializer.validated_data.get("farm")
        if farm and farm.farmer != profile:
            raise PermissionDenied("Selected farm does not belong to your account.")
        serializer.save(farmer=profile)

    def perform_update(self, serializer):
        instance = self.get_object()
        user = self.request.user
        if user.role != "admin" and instance.farmer.user != user:
            raise PermissionDenied("You can only edit your own stock listings.")
        if (
            instance.status in (StockListing.Status.UNDER_AUCTION, StockListing.Status.SOLD)
            and user.role != "admin"
        ):
            raise ValidationError(
                "Listings under active auction or already sold cannot be edited."
            )
        serializer.save()

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role != "admin" and instance.farmer.user != user:
            raise PermissionDenied("You can only delete your own stock listings.")
        if instance.status in (
            StockListing.Status.UNDER_AUCTION,
            StockListing.Status.SOLD,
        ):
            raise ValidationError(
                "Cannot delete stock that is under auction or already sold."
            )
        instance.delete()

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-image",
        parser_classes=[parsers.MultiPartParser, parsers.FormParser],
        permission_classes=[IsFarmer],
    )
    def upload_image(self, request, pk=None):
        listing = self.get_object()
        if listing.farmer.user != request.user:
            raise PermissionDenied("You can only upload images to your own stock.")
        if listing.images.count() >= 6:
            raise ValidationError("Maximum 6 images allowed per stock listing.")

        serializer = StockImageSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        is_primary = not listing.images.exists() or str(
            request.data.get("is_primary", "")
        ).lower() in ("true", "1")
        if is_primary:
            listing.images.update(is_primary=False)
        serializer.save(stock_listing=listing, is_primary=is_primary)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"images/(?P<image_id>\d+)",
        permission_classes=[IsFarmer],
    )
    def delete_image(self, request, pk=None, image_id=None):
        listing = self.get_object()
        if listing.farmer.user != request.user:
            raise PermissionDenied("Not authorized.")
        img = StockImage.objects.filter(id=image_id, stock_listing=listing).first()
        if not img:
            return Response({"detail": "Image not found."}, status=status.HTTP_404_NOT_FOUND)
        was_primary = img.is_primary
        img.delete()
        if was_primary:
            next_img = listing.images.order_by("uploaded_at").first()
            if next_img:
                next_img.is_primary = True
                next_img.save(update_fields=["is_primary"])
        return Response(status=status.HTTP_204_NO_CONTENT)
