from django.urls import path

from .views import (
    AnalyzeStockView,
    MarketAnalysisView,
    MarketPriceListView,
    MarketTrendView,
    OutcomeListView,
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
    path("market-trends/", MarketTrendView.as_view(), name="ai-market-trends"),
    path("market-analysis/", MarketAnalysisView.as_view(), name="ai-market-analysis"),
    path("outcomes/", OutcomeListView.as_view(), name="ai-outcomes"),
]
