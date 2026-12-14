from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CropCategoryViewSet, StockListingViewSet

router = DefaultRouter()
router.register("categories", CropCategoryViewSet, basename="crop-categories")
router.register("", StockListingViewSet, basename="stock-listings")

urlpatterns = [
    path("", include(router.urls)),
]
