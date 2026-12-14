from django.urls import path

from .views import (
    AnalyzeStockView,
    MarketPriceListView,
    RecommendPriceView,
    StockAnalysisDetailView,
)

urlpatterns = [
    path("analyze-stock/", AnalyzeStockView.as_view(), name="ai-analyze-stock"),
    path("recommend-price/", RecommendPriceView.as_view(), name="ai-recommend-price"),
    path(
        "stock-analysis/<int:listing_id>/",
        StockAnalysisDetailView.as_view(),
        name="ai-stock-analysis-detail",
    ),
    path("market-prices/", MarketPriceListView.as_view(), name="ai-market-prices"),
]
