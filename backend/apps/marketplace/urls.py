from django.urls import path

from .views import (
    BuyerDirectoryView,
    MarketplaceListingView,
    MarketplaceRecommendationsView,
)

urlpatterns = [
    path("", MarketplaceListingView.as_view(), name="marketplace-list"),
    path(
        "recommendations/",
        MarketplaceRecommendationsView.as_view(),
        name="marketplace-recommendations",
    ),
    path("buyers/", BuyerDirectoryView.as_view(), name="marketplace-buyers"),
]
