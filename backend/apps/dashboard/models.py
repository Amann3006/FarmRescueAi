from decimal import Decimal

from django.db import models


class PlatformSetting(models.Model):
    platform_fee_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("1.50")
    )
    default_auction_hours = models.PositiveIntegerField(default=24)
    min_bid_increment_default = models.DecimalField(
        max_digits=8, decimal_places=2, default=Decimal("0.50")
    )
    allow_new_registrations = models.BooleanField(default=True)
    maintenance_notice = models.CharField(max_length=255, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Platform Settings"

    def __str__(self):
        return f"Platform Settings (Fee {self.platform_fee_percent}%)"
