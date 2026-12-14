from django.contrib import admin

from .models import PlatformSetting


@admin.register(PlatformSetting)
class PlatformSettingAdmin(admin.ModelAdmin):
    list_display = (
        "platform_fee_percent",
        "default_auction_hours",
        "min_bid_increment_default",
        "allow_new_registrations",
        "updated_at",
    )
