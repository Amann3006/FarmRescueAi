from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.auctions.models import Auction
from apps.buyers.models import BuyerProfile
from apps.farmers.models import FarmerProfile
from apps.stock.models import StockListing
from apps.transactions.models import Transaction


def _client(user: User) -> APIClient:
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
def test_end_to_end_auction_bidding_validation_and_single_transaction():
    farmer_user = User.objects.create_user(
        email="auc_farmer@farm.in", password="Password#123", full_name="Farmer A", role="farmer"
    )
    farmer = FarmerProfile.objects.create(user=farmer_user, district="Nashik", state="Maharashtra")
    buyer1_user = User.objects.create_user(
        email="b1@buy.in", password="Password#123", full_name="Buyer 1", role="buyer"
    )
    buyer1 = BuyerProfile.objects.create(
        user=buyer1_user, business_name="Agro One", city="Pune", district="Pune", state="Maharashtra"
    )
    buyer2_user = User.objects.create_user(
        email="b2@buy.in", password="Password#123", full_name="Buyer 2", role="buyer"
    )
    BuyerProfile.objects.create(
        user=buyer2_user, business_name="Agro Two", city="Nashik", district="Nashik", state="Maharashtra"
    )

    listing = StockListing.objects.create(
        farmer=farmer,
        crop_name="Tomato",
        quantity=Decimal("1000"),
        unit="kg",
        quality_grade="grade_b",
        harvest_date=timezone.localdate(),
        location_name="Niphad",
        district="Nashik",
        state="Maharashtra",
        expected_price_per_kg=Decimal("22.00"),
        minimum_acceptable_price=Decimal("18.00"),
    )

    fc = _client(farmer_user)
    auc_resp = fc.post(
        "/api/auctions/",
        {
            "stock_listing": listing.id,
            "starting_bid_per_kg": "18.00",
            "minimum_acceptable_bid_per_kg": "18.00",
            "min_bid_increment": "1.00",
            "end_time": (timezone.now() + timedelta(hours=6)).isoformat(),
        },
        format="json",
    )
    assert auc_resp.status_code == 201
    auction_id = auc_resp.data["id"]

    # Farmer cannot delete listing while under auction
    assert fc.delete(f"/api/stock/{listing.id}/").status_code == 400

    b1c = _client(buyer1_user)
    b2c = _client(buyer2_user)

    # Reject bid below starting/minimum
    low_bid = b1c.post(f"/api/auctions/{auction_id}/bid/", {"amount_per_kg": "15.00"}, format="json")
    assert low_bid.status_code == 400

    # Valid opening bid
    bid1 = b1c.post(f"/api/auctions/{auction_id}/bid/", {"amount_per_kg": "18.50"}, format="json")
    assert bid1.status_code == 201
    assert Decimal(bid1.data["total_amount"]) == Decimal("18500.00")

    # Reject competing bid that doesn't beat increment (18.50 + 1.00 = 19.50)
    small_inc = b2c.post(f"/api/auctions/{auction_id}/bid/", {"amount_per_kg": "19.00"}, format="json")
    assert small_inc.status_code == 400

    # Valid higher bid
    bid2 = b2c.post(f"/api/auctions/{auction_id}/bid/", {"amount_per_kg": "20.00"}, format="json")
    assert bid2.status_code == 201

    # Buyer cannot accept bid on farmer's auction
    assert b2c.post(f"/api/auctions/{auction_id}/accept-bid/", {}, format="json").status_code == 403

    # Farmer accepts winning bid
    accept = fc.post(f"/api/auctions/{auction_id}/accept-bid/", {"bid_id": bid2.data["id"]}, format="json")
    assert accept.status_code == 200
    assert accept.data["transaction"]["gross_amount"] == "20000.00"
    txn_id = accept.data["transaction"]["id"]

    # Prevent duplicate transaction on second accept attempt
    second_accept = fc.post(f"/api/auctions/{auction_id}/accept-bid/", {}, format="json")
    assert second_accept.status_code == 400
    assert Transaction.objects.filter(auction_id=auction_id).count() == 1

    # Prevent late bid on accepted auction
    assert b1c.post(f"/api/auctions/{auction_id}/bid/", {"amount_per_kg": "25.00"}, format="json").status_code == 400

    # Update logistics & expenses -> check net_estimated_earnings
    upd = fc.patch(
        f"/api/transactions/{txn_id}/status/",
        {
            "status": "pickup_scheduled",
            "transport_expense": "1200.00",
            "other_expenses": "300.00",
            "transporter_name": "Nashik Agro Transport",
            "vehicle_number": "MH-15-AA-9001",
        },
        format="json",
    )
    assert upd.status_code == 200
    assert Decimal(upd.data["net_estimated_earnings"]) == Decimal("18500.00")
    assert upd.data["delivery"]["vehicle_number"] == "MH-15-AA-9001"

    # Farmer dashboard reflects actual net earnings
    dash = fc.get("/api/dashboard/farmer/")
    assert dash.status_code == 200
    assert Decimal(dash.data["summary"]["actual_net_earnings"]) == Decimal("18500.00")


@pytest.mark.django_db
def test_expired_auction_rejects_late_bid():
    farmer_user = User.objects.create_user(
        email="exp_f@farm.in", password="Password#123", full_name="Exp F", role="farmer"
    )
    farmer = FarmerProfile.objects.create(user=farmer_user, district="Pune", state="Maharashtra")
    buyer_user = User.objects.create_user(
        email="exp_b@buy.in", password="Password#123", full_name="Exp B", role="buyer"
    )
    BuyerProfile.objects.create(
        user=buyer_user, business_name="Exp Buyer", city="Pune", district="Pune", state="Maharashtra"
    )
    listing = StockListing.objects.create(
        farmer=farmer,
        crop_name="Potato",
        quantity=Decimal("500"),
        unit="kg",
        quality_grade="grade_a",
        harvest_date=timezone.localdate(),
        location_name="Baramati",
        district="Pune",
        state="Maharashtra",
        expected_price_per_kg=Decimal("22.00"),
        minimum_acceptable_price=Decimal("18.00"),
    )
    auction = Auction.objects.create(
        stock_listing=listing,
        farmer=farmer,
        starting_bid_per_kg=Decimal("18.00"),
        minimum_acceptable_bid_per_kg=Decimal("18.00"),
        start_time=timezone.now() - timedelta(hours=5),
        end_time=timezone.now() - timedelta(minutes=1),
        status=Auction.Status.LIVE,
    )
    bc = _client(buyer_user)
    resp = bc.post(f"/api/auctions/{auction.id}/bid/", {"amount_per_kg": "20.00"}, format="json")
    assert resp.status_code == 400
    auction.refresh_from_db()
    assert auction.status == Auction.Status.CLOSED
