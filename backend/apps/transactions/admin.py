from django.contrib import admin

from .models import Delivery, Transaction


class DeliveryInline(admin.StackedInline):
    model = Delivery
    extra = 0


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = (
        "reference_code",
        "stock_listing",
        "farmer",
        "buyer",
        "gross_amount",
        "net_estimated_earnings",
        "status",
        "created_at",
    )
    list_filter = ("status",)
    search_fields = ("reference_code", "stock_listing__crop_name", "buyer__business_name")
    inlines = [DeliveryInline]
