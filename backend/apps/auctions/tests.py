from datetime import timedelta
from decimal import Decimal

from asgiref.sync import async_to_sync
from channels.testing import WebsocketCommunicator
from django.utils import timezone
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.ai_engine.models import AuctionOutcome
from apps.auctions.models import Auction, AuctionRegistration
from apps.auctions.services import sync_auction_lifecycles
from apps.buyers.models import BuyerProfile
from apps.farmers.models import FarmerProfile
from apps.stock.models import StockListing
from apps.transactions.models import Transaction
from config.asgi import application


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

    # Unregistered buyer cannot bid before registering
    unreg_bid = b1c.post(f"/api/auctions/{auction_id}/bid/", {"amount_per_kg": "18.50"}, format="json")
    assert unreg_bid.status_code == 403

    # Register both buyers for this auction
    assert b1c.post(f"/api/auctions/{auction_id}/register/", {}, format="json").status_code == 201
    assert b2c.post(f"/api/auctions/{auction_id}/register/", {}, format="json").status_code == 201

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

    # Farmer cannot award to arbitrary lower bidder
    lower_accept = fc.post(f"/api/auctions/{auction_id}/accept-bid/", {"bid_id": bid1.data["id"]}, format="json")
    assert lower_accept.status_code == 400

    # Farmer accepts highest eligible winning bid
    accept = fc.post(f"/api/auctions/{auction_id}/accept-bid/", {"bid_id": bid2.data["id"]}, format="json")
    assert accept.status_code == 200
    assert accept.data["transaction"]["gross_amount"] == "20000.00"
    txn_id = accept.data["transaction"]["id"]

    # Outcome recorded as sold
    outcome = AuctionOutcome.objects.get(auction_id=auction_id)
    assert outcome.outcome_status == AuctionOutcome.OutcomeStatus.SOLD
    assert Decimal(outcome.final_sale_price_per_kg) == Decimal("20.00")
    assert outcome.registered_buyer_count == 2
    assert outcome.total_bids == 2

    # Outcomes endpoint returns recorded dataset
    out_resp = fc.get("/api/ai/outcomes/")
    assert out_resp.status_code == 200
    assert out_resp.data["summary"]["sold_count"] == 1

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


@pytest.mark.django_db
def test_auction_method_restrictions_flagged_guard_and_won_filter():
    farmer_user = User.objects.create_user(
        email="sec_f@farm.in", password="Password#123", full_name="Sec Farmer", role="farmer"
    )
    farmer = FarmerProfile.objects.create(user=farmer_user, district="Nashik", state="Maharashtra")
    buyer1_user = User.objects.create_user(
        email="sec_b1@buy.in", password="Password#123", full_name="Sec B1", role="buyer"
    )
    BuyerProfile.objects.create(
        user=buyer1_user, business_name="Buyer One", city="Pune", district="Pune", state="Maharashtra"
    )
    buyer2_user = User.objects.create_user(
        email="sec_b2@buy.in", password="Password#123", full_name="Sec B2", role="buyer"
    )
    BuyerProfile.objects.create(
        user=buyer2_user, business_name="Buyer Two", city="Nashik", district="Nashik", state="Maharashtra"
    )

    flagged = StockListing.objects.create(
        farmer=farmer,
        crop_name="Onion",
        quantity=Decimal("500"),
        unit="kg",
        quality_grade="grade_b",
        harvest_date=timezone.localdate(),
        location_name="Niphad",
        district="Nashik",
        state="Maharashtra",
        expected_price_per_kg=Decimal("24.00"),
        minimum_acceptable_price=Decimal("20.00"),
        is_flagged=True,
    )
    fc = _client(farmer_user)
    flagged_auc = fc.post(
        "/api/auctions/",
        {
            "stock_listing": flagged.id,
            "starting_bid_per_kg": "20.00",
            "minimum_acceptable_bid_per_kg": "20.00",
            "end_time": (timezone.now() + timedelta(hours=6)).isoformat(),
        },
        format="json",
    )
    assert flagged_auc.status_code == 400

    clean_listing = StockListing.objects.create(
        farmer=farmer,
        crop_name="Tomato",
        quantity=Decimal("500"),
        unit="kg",
        quality_grade="grade_a",
        harvest_date=timezone.localdate(),
        location_name="Niphad",
        district="Nashik",
        state="Maharashtra",
        expected_price_per_kg=Decimal("24.00"),
        minimum_acceptable_price=Decimal("20.00"),
    )
    auc_resp = fc.post(
        "/api/auctions/",
        {
            "stock_listing": clean_listing.id,
            "starting_bid_per_kg": "20.00",
            "minimum_acceptable_bid_per_kg": "20.00",
            "end_time": (timezone.now() + timedelta(hours=6)).isoformat(),
        },
        format="json",
    )
    assert auc_resp.status_code == 201
    auc_id = auc_resp.data["id"]

    b1c = _client(buyer1_user)
    b2c = _client(buyer2_user)

    assert b1c.post(f"/api/auctions/{auc_id}/register/", {}, format="json").status_code == 201
    assert b2c.post(f"/api/auctions/{auc_id}/register/", {}, format="json").status_code == 201

    # Direct PATCH/DELETE on auction must be disallowed (405)
    assert b1c.delete(f"/api/auctions/{auc_id}/").status_code == 405
    assert b1c.patch(f"/api/auctions/{auc_id}/", {"status": "cancelled"}, format="json").status_code == 405

    b1_bid = b1c.post(f"/api/auctions/{auc_id}/bid/", {"amount_per_kg": "21.00"}, format="json")
    b2_bid = b2c.post(f"/api/auctions/{auc_id}/bid/", {"amount_per_kg": "23.00"}, format="json")
    assert b1_bid.status_code == 201 and b2_bid.status_code == 201

    assert fc.post(f"/api/auctions/{auc_id}/accept-bid/", {"bid_id": b2_bid.data["id"]}, format="json").status_code == 200

    # Buyer 2 won, Buyer 1 lost -> ?won=true must only return for Buyer 2
    b1_won = b1c.get("/api/auctions/?won=true")
    b2_won = b2c.get("/api/auctions/?won=true")
    assert b1_won.status_code == 200 and b1_won.data["count"] == 0
    assert b2_won.status_code == 200 and b2_won.data["count"] == 1
    assert b2_won.data["results"][0]["winning_bid_amount_per_kg"] == "23.00"


@pytest.mark.django_db
def test_registration_deadline_verified_eligibility_lifecycle_and_ws_auth():
    farmer_user = User.objects.create_user(
        email="life_f@farm.in", password="Password#123", full_name="Life Farmer", role="farmer"
    )
    farmer = FarmerProfile.objects.create(user=farmer_user, district="Nashik", state="Maharashtra")
    unverified_buyer_user = User.objects.create_user(
        email="unver_b@buy.in", password="Password#123", full_name="Unverified B", role="buyer"
    )
    BuyerProfile.objects.create(
        user=unverified_buyer_user,
        business_name="Unverified Agro",
        city="Pune",
        district="Pune",
        state="Maharashtra",
        verified_business=False,
    )
    verified_buyer_user = User.objects.create_user(
        email="ver_b@buy.in", password="Password#123", full_name="Verified B", role="buyer"
    )
    verified_buyer = BuyerProfile.objects.create(
        user=verified_buyer_user,
        business_name="Verified Agro",
        city="Nashik",
        district="Nashik",
        state="Maharashtra",
        verified_business=True,
    )
    listing = StockListing.objects.create(
        farmer=farmer,
        crop_name="Mango",
        quantity=Decimal("800"),
        unit="kg",
        quality_grade="grade_a",
        harvest_date=timezone.localdate(),
        location_name="Niphad",
        district="Nashik",
        state="Maharashtra",
        expected_price_per_kg=Decimal("60.00"),
        minimum_acceptable_price=Decimal("50.00"),
    )

    fc = _client(farmer_user)
    start_future = timezone.now() + timedelta(hours=2)
    reg_deadline = timezone.now() + timedelta(hours=1)
    end_future = timezone.now() + timedelta(hours=6)

    sched_resp = fc.post(
        "/api/auctions/",
        {
            "stock_listing": listing.id,
            "starting_bid_per_kg": "50.00",
            "minimum_acceptable_bid_per_kg": "50.00",
            "start_time": start_future.isoformat(),
            "registration_deadline": reg_deadline.isoformat(),
            "end_time": end_future.isoformat(),
            "require_verified_buyer": True,
        },
        format="json",
    )
    assert sched_resp.status_code == 201
    assert sched_resp.data["status"] == "scheduled"
    auc_id = sched_resp.data["id"]

    # Unverified buyer rejected when require_verified_buyer=True
    ubc = _client(unverified_buyer_user)
    assert ubc.post(f"/api/auctions/{auc_id}/register/", {}, format="json").status_code == 403

    # Verified buyer registers before deadline
    vbc = _client(verified_buyer_user)
    assert vbc.post(f"/api/auctions/{auc_id}/register/", {}, format="json").status_code == 201

    # Bidding fails while auction is still scheduled
    assert vbc.post(f"/api/auctions/{auc_id}/bid/", {"amount_per_kg": "52.00"}, format="json").status_code == 400

    # Once registration_deadline passes, new registrations are rejected
    Auction.objects.filter(id=auc_id).update(registration_deadline=timezone.now() - timedelta(minutes=1))
    BuyerProfile.objects.filter(id=verified_buyer.id).update(verified_business=True)
    AuctionRegistration.objects.filter(auction_id=auc_id, buyer=verified_buyer).delete()
    assert vbc.post(f"/api/auctions/{auc_id}/register/", {}, format="json").status_code == 400

    # Automatic lifecycle SCHEDULED -> LIVE -> CLOSED (unsold outcome recorded)
    Auction.objects.filter(id=auc_id).update(start_time=timezone.now() - timedelta(minutes=10))
    counts_open = sync_auction_lifecycles()
    assert counts_open["activated"] == 1
    assert Auction.objects.get(id=auc_id).status == Auction.Status.LIVE

    Auction.objects.filter(id=auc_id).update(end_time=timezone.now() - timedelta(minutes=1))
    counts_close = sync_auction_lifecycles()
    assert counts_close["closed"] == 1
    assert Auction.objects.get(id=auc_id).status == Auction.Status.CLOSED
    listing.refresh_from_db()
    assert listing.status == StockListing.Status.ACTIVE
    outcome = AuctionOutcome.objects.get(auction_id=auc_id)
    assert outcome.outcome_status == AuctionOutcome.OutcomeStatus.UNSOLD_EXPIRED

    # WebSocket security: anonymous rejected (4401), ticket-authenticated accepted
    async def _check_ws(ticket: str | None):
        qs = f"?ticket={ticket}" if ticket else ""
        comm = WebsocketCommunicator(application, f"/ws/auctions/{auc_id}/{qs}")
        connected, code = await comm.connect()
        if connected:
            await comm.disconnect()
        return connected, code

    anon_ok, anon_code = async_to_sync(_check_ws)(None)
    assert not anon_ok
    assert anon_code == 4401

    ticket_resp = vbc.post("/api/auth/ws-ticket/", {}, format="json")
    assert ticket_resp.status_code == 200
    auth_ok, _ = async_to_sync(_check_ws)(ticket_resp.data["ticket"])
    assert auth_ok
