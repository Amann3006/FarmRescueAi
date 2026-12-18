from django.core.management.base import BaseCommand

from apps.auctions.services import sync_auction_lifecycles


class Command(BaseCommand):
    help = "Transition SCHEDULED -> LIVE and LIVE -> CLOSED auctions based on timestamps."

    def handle(self, *args, **options):
        counts = sync_auction_lifecycles()
        self.stdout.write(
            self.style.SUCCESS(
                f"Auction lifecycle synced: {counts['activated']} activated, {counts['closed']} closed."
            )
        )
