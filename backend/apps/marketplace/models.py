from django.db import models

from apps.buyers.models import BuyerProfile
from apps.stock.models import StockListing


class BuyerMatch(models.Model):
    stock_listing = models.ForeignKey(
        StockListing, on_delete=models.CASCADE, related_name="buyer_matches"
    )
    buyer = models.ForeignKey(
        BuyerProfile, on_delete=models.CASCADE, related_name="stock_matches"
    )
    match_score = models.PositiveSmallIntegerField(db_index=True)
    reasons = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("stock_listing", "buyer")
        ordering = ["-match_score", "-updated_at"]

    def __str__(self):
        return f"{self.stock_listing.crop_name} ↔ {self.buyer.business_name} ({self.match_score}%)"
