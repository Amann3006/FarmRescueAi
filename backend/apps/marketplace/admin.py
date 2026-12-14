from django.contrib import admin

from .models import BuyerMatch


@admin.register(BuyerMatch)
class BuyerMatchAdmin(admin.ModelAdmin):
    list_display = ("stock_listing", "buyer", "match_score", "updated_at")
    list_filter = ("match_score",)
    search_fields = ("stock_listing__crop_name", "buyer__business_name")
