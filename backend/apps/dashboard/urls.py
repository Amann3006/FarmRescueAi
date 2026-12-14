from django.urls import path

from .views import (
    AdminAuctionsMonitorView,
    AdminDashboardView,
    AdminListingsModerateView,
    AdminTransactionsMonitorView,
    AdminUsersManageView,
    BuyerDashboardView,
    FarmerDashboardView,
)

urlpatterns = [
    path("farmer/", FarmerDashboardView.as_view(), name="dashboard-farmer"),
    path("buyer/", BuyerDashboardView.as_view(), name="dashboard-buyer"),
    path("admin/", AdminDashboardView.as_view(), name="dashboard-admin"),
    path("admin/users/", AdminUsersManageView.as_view(), name="admin-users"),
    path("admin/listings/", AdminListingsModerateView.as_view(), name="admin-listings"),
    path("admin/auctions/", AdminAuctionsMonitorView.as_view(), name="admin-auctions"),
    path(
        "admin/transactions/",
        AdminTransactionsMonitorView.as_view(),
        name="admin-transactions",
    ),
]
