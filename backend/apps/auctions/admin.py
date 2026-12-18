from django.contrib import admin

from .models import Auction, AuctionRegistration, Bid


class BidInline(admin.TabularInline):
    model = Bid
    extra = 0
    readonly_fields = ("buyer", "amount_per_kg", "total_amount", "is_winning", "created_at")


@admin.register(Auction)
class AuctionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "stock_listing",
        "farmer",
        "starting_bid_per_kg",
        "current_highest_bid_per_kg",
        "bid_count",
        "status",
        "registration_deadline",
        "end_time",
    )
    list_filter = ("status",)
    inlines = [BidInline]


@admin.register(AuctionRegistration)
class AuctionRegistrationAdmin(admin.ModelAdmin):
    list_display = ("auction", "buyer", "status", "registered_at")
    list_filter = ("status",)


@admin.register(Bid)
class BidAdmin(admin.ModelAdmin):
    list_display = ("auction", "buyer", "amount_per_kg", "total_amount", "is_winning", "created_at")
    list_filter = ("is_winning",)
