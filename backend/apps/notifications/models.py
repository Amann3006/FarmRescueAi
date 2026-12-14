from django.conf import settings
from django.db import models


class Notification(models.Model):
    class NotificationType(models.TextChoices):
        NEW_BID = "new_bid", "New Bid Received"
        OUTBID = "outbid", "Higher Competing Bid"
        AUCTION_ENDING = "auction_ending", "Auction Ending Soon"
        AUCTION_WON = "auction_won", "Auction Won"
        BID_ACCEPTED = "bid_accepted", "Bid Accepted"
        TRANSACTION_UPDATE = "transaction_update", "Transaction Update"
        BUYER_MATCH = "buyer_match", "New Buyer Match"
        URGENCY_ALERT = "urgency_alert", "Stock Urgency Alert"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(
        max_length=32, choices=NotificationType.choices, db_index=True
    )
    title = models.CharField(max_length=180)
    message = models.TextField()
    action_url = models.CharField(max_length=255, blank=True, default="")
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.notification_type}] {self.title} -> {self.user.email}"


def create_notification(
    user, notification_type: str, title: str, message: str, action_url: str = ""
):
    return Notification.objects.create(
        user=user,
        notification_type=notification_type,
        title=title,
        message=message,
        action_url=action_url,
    )
