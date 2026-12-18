from datetime import timedelta
from decimal import Decimal
from pathlib import Path
import shutil

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User
from apps.ai_engine.models import AuctionOutcome
from apps.ai_engine.services.market_provider import ensure_sample_market_prices
from apps.ai_engine.services.outcome_tracker import record_auction_outcome
from apps.ai_engine.services.rescue_analyzer import analyze_and_save_stock
from apps.auctions.models import Auction, AuctionRegistration, Bid
from apps.buyers.models import BuyerProfile, BuyerRequirement
from apps.dashboard.models import PlatformSetting
from apps.farmers.models import Farm, FarmerProfile
from apps.marketplace.services import compute_matches_for_listing
from apps.notifications.models import Notification, create_notification
from apps.stock.models import CropCategory, StockImage, StockListing
from apps.transactions.models import Delivery, Transaction


class Command(BaseCommand):
    help = "Seed FarmRescue AI with realistic demonstration accounts, stock, auctions, and sample mandi data."

    def handle(self, *args, **options):
        self.stdout.write("Seeding FarmRescue AI demonstration dataset...")
        PlatformSetting.objects.get_or_create(id=1)
        ensure_sample_market_prices()

        # 1. Crop Categories
        categories_data = [
            ("Fresh Vegetables", "fresh-vegetables", "high", "Keep shaded at 10-15°C; dispatch within 48h"),
            ("Orchard Fruits", "orchard-fruits", "medium", "Ventilated crates; avoid bruising"),
            ("Root & Bulb Crops", "root-bulb-crops", "low", "Dry, ventilated godown storage"),
            ("Leafy Greens & Herbs", "leafy-greens", "high", "Pre-cool immediately; critical 24h window"),
            ("Spices & Chilies", "spices-chilies", "medium", "Low humidity ventilation"),
        ]
        cat_map = {}
        for name, slug, tier, guidance in categories_data:
            cat, _ = CropCategory.objects.get_or_create(
                slug=slug,
                defaults={
                    "name": name,
                    "perishability_tier": tier,
                    "typical_storage_guidance": guidance,
                },
            )
            cat_map[slug] = cat

        # 2. Users (Farmer, Second Farmer, Buyer, Second Buyer, Admin)
        admin_user, _ = User.objects.get_or_create(
            email="admin@farmrescue.demo",
            defaults={
                "full_name": "Vikram Kulkarni (Platform Admin)",
                "phone": "+91 9800000001",
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_verified": True,
            },
        )
        admin_user.set_password("FarmRescue#2026")
        admin_user.save()

        farmer1_user, _ = User.objects.get_or_create(
            email="farmer@farmrescue.demo",
            defaults={
                "full_name": "Ramesh Patil",
                "phone": "+91 9823011223",
                "role": User.Role.FARMER,
                "is_verified": True,
            },
        )
        farmer1_user.set_password("FarmRescue#2026")
        farmer1_user.save()
        farmer1, _ = FarmerProfile.objects.get_or_create(
            user=farmer1_user,
            defaults={
                "village": "Niphad",
                "taluka": "Niphad",
                "district": "Nashik",
                "state": "Maharashtra",
                "pincode": "422303",
                "bio": "Horticulture grower cultivating Roma tomatoes, red onions, and table grapes across 12 acres.",
                "payout_upi_or_bank": "ramesh.patil@okicici",
            },
        )
        farm1, _ = Farm.objects.get_or_create(
            farmer=farmer1,
            name="Patil Riverbank Farm",
            defaults={
                "location_name": "Niphad Road, Nashik",
                "district": "Nashik",
                "state": "Maharashtra",
                "latitude": Decimal("20.077200"),
                "longitude": Decimal("74.104500"),
                "area_acres": Decimal("12.00"),
                "soil_type": "Black Basalt Loam",
                "storage_facility": Farm.StorageFacility.SHADED_SHED,
            },
        )

        farmer2_user, _ = User.objects.get_or_create(
            email="sunita.farmer@farmrescue.demo",
            defaults={
                "full_name": "Sunita Jadhav",
                "phone": "+91 9823044556",
                "role": User.Role.FARMER,
                "is_verified": True,
            },
        )
        farmer2_user.set_password("FarmRescue#2026")
        farmer2_user.save()
        farmer2, _ = FarmerProfile.objects.get_or_create(
            user=farmer2_user,
            defaults={
                "village": "Baramati",
                "district": "Pune",
                "state": "Maharashtra",
                "pincode": "413102",
                "bio": "FPO member supplying graded pomegranates, mangoes, and capsicum.",
            },
        )
        farm2, _ = Farm.objects.get_or_create(
            farmer=farmer2,
            name="Sahyadri Valley Orchards",
            defaults={
                "location_name": "Baramati MIDC Belt",
                "district": "Pune",
                "state": "Maharashtra",
                "latitude": Decimal("18.151600"),
                "longitude": Decimal("74.577700"),
                "area_acres": Decimal("8.50"),
                "storage_facility": Farm.StorageFacility.COLD_STORAGE,
            },
        )

        buyer1_user, _ = User.objects.get_or_create(
            email="buyer@farmrescue.demo",
            defaults={
                "full_name": "Ananya Deshmukh",
                "phone": "+91 9822099887",
                "role": User.Role.BUYER,
                "is_verified": True,
            },
        )
        buyer1_user.set_password("FarmRescue#2026")
        buyer1_user.save()
        buyer1, _ = BuyerProfile.objects.get_or_create(
            user=buyer1_user,
            defaults={
                "business_name": "Sahyadri Agro Processors Pvt Ltd",
                "buyer_type": BuyerProfile.BuyerType.FOOD_PROCESSOR,
                "gst_number": "27AABCS1429B1ZB",
                "city": "Pune",
                "district": "Pune",
                "state": "Maharashtra",
                "latitude": Decimal("18.520400"),
                "longitude": Decimal("73.856700"),
                "preferred_crops": ["Tomato", "Onion", "Mango", "Green Chili"],
                "min_order_kg": Decimal("500"),
                "max_order_kg": Decimal("15000"),
                "verified_business": True,
            },
        )

        buyer2_user, _ = User.objects.get_or_create(
            email="wholesale@farmrescue.demo",
            defaults={
                "full_name": "Karthik Nair",
                "phone": "+91 9811122334",
                "role": User.Role.BUYER,
                "is_verified": True,
            },
        )
        buyer2_user.set_password("FarmRescue#2026")
        buyer2_user.save()
        buyer2, _ = BuyerProfile.objects.get_or_create(
            user=buyer2_user,
            defaults={
                "business_name": "Deccan Fresh Wholesale Mart",
                "buyer_type": BuyerProfile.BuyerType.WHOLESALER,
                "city": "Nashik",
                "district": "Nashik",
                "state": "Maharashtra",
                "latitude": Decimal("19.997500"),
                "longitude": Decimal("73.789800"),
                "preferred_crops": ["Tomato", "Onion", "Potato", "Capsicum", "Pomegranate"],
                "min_order_kg": Decimal("300"),
                "max_order_kg": Decimal("10000"),
                "verified_business": True,
            },
        )

        BuyerRequirement.objects.get_or_create(
            buyer=buyer1,
            crop_name="Tomato",
            defaults={
                "min_quantity_kg": Decimal("800"),
                "max_quantity_kg": Decimal("8000"),
                "preferred_quality": BuyerRequirement.QualityPreference.PROCESSING,
                "max_price_per_kg": Decimal("22.00"),
                "preferred_districts": ["Nashik", "Pune"],
                "notes": "For pulp and puree processing; rapid pickup available within 12 hours.",
            },
        )
        BuyerRequirement.objects.get_or_create(
            buyer=buyer2,
            crop_name="Onion",
            defaults={
                "min_quantity_kg": Decimal("1000"),
                "max_quantity_kg": Decimal("10000"),
                "preferred_quality": BuyerRequirement.QualityPreference.GRADE_B,
                "max_price_per_kg": Decimal("27.00"),
                "preferred_districts": ["Nashik"],
                "notes": "Bulk wholesale bags for Pune & Mumbai retail distribution.",
            },
        )

        # Ensure seed images exist in media/stock_images/seed/
        seed_src = Path(settings.MEDIA_ROOT) / "seed"
        seed_dest = Path(settings.MEDIA_ROOT) / "stock_images" / "seed"
        seed_dest.mkdir(parents=True, exist_ok=True)
        for fname in ("hero-harvest.jpg", "crops-crates.jpg", "mandi-logistics.jpg"):
            if (seed_src / fname).exists() and not (seed_dest / fname).exists():
                shutil.copy2(seed_src / fname, seed_dest / fname)

        if StockListing.objects.exists():
            self.stdout.write(self.style.SUCCESS("Seed data already exists. Skipping duplicate creation."))
            return

        today = timezone.localdate()
        now = timezone.now()

        # 3. Stock Listings
        lot_tomato = StockListing.objects.create(
            farmer=farmer1,
            farm=farm1,
            crop_name="Tomato",
            category=cat_map["fresh-vegetables"],
            quantity=Decimal("2400"),
            unit=StockListing.Unit.KG,
            quality_grade=StockListing.QualityGrade.PROCESSING,
            harvest_date=today - timedelta(days=3),
            preferred_pickup_date=today + timedelta(days=1),
            location_name="Niphad Collection Shed",
            district="Nashik",
            state="Maharashtra",
            latitude=Decimal("20.077200"),
            longitude=Decimal("74.104500"),
            expected_price_per_kg=Decimal("18.50"),
            minimum_acceptable_price=Decimal("14.50"),
            storage_conditions="Shaded plastic crates (ambient 31°C)",
            storage_temperature_c=Decimal("31.0"),
            storage_humidity_pct=Decimal("72.0"),
            description="2.4 tons of ripe Roma tomatoes ready for immediate puree/pulp processing or rapid wholesale dispatch.",
            status=StockListing.Status.UNDER_AUCTION,
        )
        StockImage.objects.create(
            stock_listing=lot_tomato,
            image="stock_images/seed/crops-crates.jpg",
            caption="Sorted tomato crates at Niphad farm gate",
            is_primary=True,
        )

        lot_onion = StockListing.objects.create(
            farmer=farmer1,
            farm=farm1,
            crop_name="Onion",
            category=cat_map["root-bulb-crops"],
            quantity=Decimal("4.5"),
            unit=StockListing.Unit.TON,
            quality_grade=StockListing.QualityGrade.GRADE_B,
            harvest_date=today - timedelta(days=5),
            preferred_pickup_date=today + timedelta(days=2),
            location_name="Lasalgaon Farm Godown",
            district="Nashik",
            state="Maharashtra",
            expected_price_per_kg=Decimal("23.00"),
            minimum_acceptable_price=Decimal("19.00"),
            storage_conditions="Ventilated bamboo chawl godown",
            storage_temperature_c=Decimal("26.0"),
            description="4.5 metric tons of cured Nashik red onions packed in 50kg mesh sacks.",
            status=StockListing.Status.UNDER_AUCTION,
        )
        StockImage.objects.create(
            stock_listing=lot_onion,
            image="stock_images/seed/hero-harvest.jpg",
            caption="Nashik red onions and fresh produce ready for dispatch",
            is_primary=True,
        )

        lot_mango = StockListing.objects.create(
            farmer=farmer2,
            farm=farm2,
            crop_name="Mango",
            category=cat_map["orchard-fruits"],
            quantity=Decimal("60"),
            unit=StockListing.Unit.CRATE,
            quality_grade=StockListing.QualityGrade.GRADE_A,
            harvest_date=today - timedelta(days=1),
            preferred_pickup_date=today + timedelta(days=2),
            location_name="Baramati Cold Room",
            district="Pune",
            state="Maharashtra",
            expected_price_per_kg=Decimal("64.00"),
            minimum_acceptable_price=Decimal("54.00"),
            storage_conditions="Cold storage pre-cooled at 13°C",
            storage_temperature_c=Decimal("13.0"),
            storage_humidity_pct=Decimal("85.0"),
            description="Export-grade Alphonso/Kesar mangoes sorted into 20kg ventilated crates.",
            status=StockListing.Status.ACTIVE,
        )
        StockImage.objects.create(
            stock_listing=lot_mango,
            image="stock_images/seed/mandi-logistics.jpg",
            caption="Pre-cooled mango crates at cold-chain hub",
            is_primary=True,
        )

        lot_spinach = StockListing.objects.create(
            farmer=farmer1,
            farm=farm1,
            crop_name="Spinach / Leafy Greens",
            category=cat_map["leafy-greens"],
            quantity=Decimal("650"),
            unit=StockListing.Unit.KG,
            quality_grade=StockListing.QualityGrade.GRADE_A,
            harvest_date=today - timedelta(days=2),
            preferred_pickup_date=today,
            location_name="Niphad Field Gate",
            district="Nashik",
            state="Maharashtra",
            expected_price_per_kg=Decimal("17.00"),
            minimum_acceptable_price=Decimal("12.00"),
            storage_conditions="Open shaded racks (high perishability)",
            storage_temperature_c=Decimal("33.0"),
            description="Fresh palak bundles harvested 48 hours ago; requires immediate local HoReCa or retail pickup.",
            status=StockListing.Status.ACTIVE,
        )
        StockImage.objects.create(
            stock_listing=lot_spinach,
            image="stock_images/seed/hero-harvest.jpg",
            caption="Fresh leafy greens bundled for urgent pickup",
            is_primary=True,
        )

        # Sold listing + completed/in-transit transaction for Farmer 1
        lot_chili_sold = StockListing.objects.create(
            farmer=farmer1,
            farm=farm1,
            crop_name="Green Chili",
            category=cat_map["spices-chilies"],
            quantity=Decimal("1200"),
            unit=StockListing.Unit.KG,
            quality_grade=StockListing.QualityGrade.GRADE_B,
            harvest_date=today - timedelta(days=6),
            preferred_pickup_date=today - timedelta(days=3),
            location_name="Niphad Collection Shed",
            district="Nashik",
            state="Maharashtra",
            expected_price_per_kg=Decimal("36.00"),
            minimum_acceptable_price=Decimal("30.00"),
            storage_conditions="Ventilated gunny sacks",
            description="1.2 tons of fresh G4 green chilies sold via FarmRescue auction.",
            status=StockListing.Status.SOLD,
        )
        StockImage.objects.create(
            stock_listing=lot_chili_sold,
            image="stock_images/seed/crops-crates.jpg",
            caption="Green chili harvest crates",
            is_primary=True,
        )

        for listing in (lot_tomato, lot_onion, lot_mango, lot_spinach, lot_chili_sold):
            analyze_and_save_stock(listing)
            compute_matches_for_listing(listing)

        # 4. Auctions & Bids
        auction_tomato = Auction.objects.create(
            stock_listing=lot_tomato,
            farmer=farmer1,
            starting_bid_per_kg=Decimal("15.00"),
            minimum_acceptable_bid_per_kg=Decimal("14.50"),
            min_bid_increment=Decimal("0.50"),
            current_highest_bid_per_kg=Decimal("17.50"),
            bid_count=2,
            start_time=now - timedelta(hours=3),
            registration_deadline=now + timedelta(hours=12),
            end_time=now + timedelta(hours=18),
            status=Auction.Status.LIVE,
        )
        AuctionRegistration.objects.get_or_create(
            auction=auction_tomato,
            buyer=buyer1,
            defaults={"status": AuctionRegistration.Status.APPROVED},
        )
        AuctionRegistration.objects.get_or_create(
            auction=auction_tomato,
            buyer=buyer2,
            defaults={"status": AuctionRegistration.Status.APPROVED},
        )
        Bid.objects.create(
            auction=auction_tomato,
            buyer=buyer2,
            amount_per_kg=Decimal("16.00"),
            total_amount=(Decimal("16.00") * lot_tomato.quantity_in_kg).quantize(Decimal("0.01")),
            notes="Can send pickup truck tomorrow morning.",
        )
        Bid.objects.create(
            auction=auction_tomato,
            buyer=buyer1,
            amount_per_kg=Decimal("17.50"),
            total_amount=(Decimal("17.50") * lot_tomato.quantity_in_kg).quantize(Decimal("0.01")),
            notes="Priority processing dispatch within 6 hours.",
        )

        auction_onion = Auction.objects.create(
            stock_listing=lot_onion,
            farmer=farmer1,
            starting_bid_per_kg=Decimal("20.00"),
            minimum_acceptable_bid_per_kg=Decimal("19.00"),
            min_bid_increment=Decimal("0.50"),
            current_highest_bid_per_kg=Decimal("21.50"),
            bid_count=1,
            start_time=now - timedelta(hours=2),
            registration_deadline=now + timedelta(hours=24),
            end_time=now + timedelta(hours=36),
            status=Auction.Status.LIVE,
        )
        AuctionRegistration.objects.get_or_create(
            auction=auction_onion,
            buyer=buyer2,
            defaults={"status": AuctionRegistration.Status.APPROVED},
        )
        Bid.objects.create(
            auction=auction_onion,
            buyer=buyer2,
            amount_per_kg=Decimal("21.50"),
            total_amount=(Decimal("21.50") * lot_onion.quantity_in_kg).quantize(Decimal("0.01")),
            notes="Full 4.5-ton pickup via 6-wheeler.",
        )

        auction_chili = Auction.objects.create(
            stock_listing=lot_chili_sold,
            farmer=farmer1,
            starting_bid_per_kg=Decimal("31.00"),
            minimum_acceptable_bid_per_kg=Decimal("30.00"),
            min_bid_increment=Decimal("0.50"),
            current_highest_bid_per_kg=Decimal("35.00"),
            bid_count=1,
            start_time=now - timedelta(days=4),
            registration_deadline=now - timedelta(days=3, hours=6),
            end_time=now - timedelta(days=3),
            status=Auction.Status.ACCEPTED,
        )
        AuctionRegistration.objects.get_or_create(
            auction=auction_chili,
            buyer=buyer1,
            defaults={"status": AuctionRegistration.Status.APPROVED},
        )
        win_bid = Bid.objects.create(
            auction=auction_chili,
            buyer=buyer1,
            amount_per_kg=Decimal("35.00"),
            total_amount=(Decimal("35.00") * lot_chili_sold.quantity_in_kg).quantize(Decimal("0.01")),
            is_winning=True,
        )
        auction_chili.winning_bid = win_bid
        auction_chili.save(update_fields=["winning_bid"])
        record_auction_outcome(auction_chili, outcome_status=AuctionOutcome.OutcomeStatus.SOLD)

        txn = Transaction.objects.create(
            farmer=farmer1,
            buyer=buyer1,
            stock_listing=lot_chili_sold,
            auction=auction_chili,
            winning_bid=win_bid,
            quantity_kg=lot_chili_sold.quantity_in_kg,
            agreed_price_per_kg=Decimal("35.00"),
            gross_amount=win_bid.total_amount,
            transport_expense=Decimal("1800.00"),
            other_expenses=Decimal("400.00"),
            pickup_date=today - timedelta(days=2),
            delivery_address="Sahyadri Processing Park, Pune",
            status=Transaction.Status.IN_TRANSIT,
            notes="Dispatched on schedule after weighbridge verification.",
        )
        Delivery.objects.create(
            transaction=txn,
            transporter_name="Kisan Express Logistics",
            vehicle_number="MH-15-TR-4821",
            driver_phone="+91 9823099001",
            pickup_window="06:00 AM – 08:00 AM",
            tracking_note="Departed Nashik aggregation point toward Pune unit (milestone tracking).",
        )

        create_notification(
            user=farmer1_user,
            notification_type=Notification.NotificationType.NEW_BID,
            title="New bid ₹17.50/kg on Tomato",
            message="Sahyadri Agro Processors Pvt Ltd placed a leading bid of ₹17.50/kg on Auction #1.",
            action_url=f"/auctions/{auction_tomato.id}",
        )
        create_notification(
            user=farmer1_user,
            notification_type=Notification.NotificationType.URGENCY_ALERT,
            title="Critical urgency detected on Spinach / Leafy Greens",
            message="Rule-based/AI triage flagged 650 kg leafy greens as high/critical priority. Launch a quick auction.",
            action_url=f"/stock/{lot_spinach.id}",
        )
        create_notification(
            user=buyer2_user,
            notification_type=Notification.NotificationType.OUTBID,
            title="You were outbid on Tomato",
            message="A competing bid of ₹17.50/kg is now leading on Nashik Tomato lot.",
            action_url=f"/auctions/{auction_tomato.id}",
        )

        self.stdout.write(self.style.SUCCESS("FarmRescue AI seed dataset created successfully!"))
