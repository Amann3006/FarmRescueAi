from datetime import timedelta
from decimal import Decimal
import io
from unittest.mock import Mock, patch

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image
import pytest
import requests
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.ai_engine.models import MarketPrice
from apps.buyers.models import BuyerProfile, BuyerRequirement
from apps.farmers.models import FarmerProfile
from apps.notifications.models import Notification
from apps.stock.models import CropCategory, StockListing


def _auth_client(user: User) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_ai_fallback_and_price_recommendation_labels(settings):
    settings.AGMARKNET_API_KEY = ""
    settings.GEMINI_API_KEY = ""

    farmer_user = User.objects.create_user(
        email="f_ai@farm.in", password="Password#123", full_name="Farmer AI", role="farmer"
    )
    farmer = FarmerProfile.objects.create(user=farmer_user, district="Nashik", state="Maharashtra")
    listing = StockListing.objects.create(
        farmer=farmer,
        crop_name="Tomato",
        quantity=Decimal("1000"),
        unit="kg",
        quality_grade="processing",
        harvest_date=timezone.localdate() - timedelta(days=3),
        location_name="Niphad",
        district="Nashik",
        state="Maharashtra",
        expected_price_per_kg=Decimal("19.00"),
        minimum_acceptable_price=Decimal("15.00"),
        storage_conditions="Open field crates",
    )

    client = _auth_client(farmer_user)
    resp = client.post("/api/ai/analyze-stock/", {"stock_listing_id": listing.id}, format="json")
    assert resp.status_code == 201
    assert resp.data["analysis_source"] == "rule_based_fallback"
    assert resp.data["is_ai_generated"] is False
    assert resp.data["urgency_level"] in ("high", "critical")
    assert "Fallback" in resp.data["confidence_note"]

    price_resp = client.post(
        "/api/ai/recommend-price/",
        {"crop_name": "Tomato", "district": "Nashik", "quality_grade": "processing", "quantity_kg": 1000},
        format="json",
    )
    assert price_resp.status_code == 200
    assert price_resp.data["is_sample_data"] is True
    assert "Sample" in price_resp.data["data_source"]
    assert price_resp.data["suggested_starting_auction_price_per_kg"] is not None


@pytest.mark.django_db
def test_stock_crud_image_upload_and_ownership():
    f1 = User.objects.create_user(email="f1@farm.in", password="Password#123", full_name="F1", role="farmer")
    f2 = User.objects.create_user(email="f2@farm.in", password="Password#123", full_name="F2", role="farmer")
    FarmerProfile.objects.create(user=f1, district="Nashik", state="Maharashtra")
    FarmerProfile.objects.create(user=f2, district="Pune", state="Maharashtra")
    cat = CropCategory.objects.create(name="Vegetables", slug="vegetables")

    c1 = _auth_client(f1)
    create_resp = c1.post(
        "/api/stock/",
        {
            "crop_name": "Onion",
            "category": cat.id,
            "quantity": "2.0",
            "unit": "ton",
            "quality_grade": "grade_b",
            "harvest_date": timezone.localdate().isoformat(),
            "location_name": "Lasalgaon",
            "district": "Nashik",
            "state": "Maharashtra",
            "expected_price_per_kg": "24.00",
            "minimum_acceptable_price": "20.00",
        },
        format="json",
    )
    assert create_resp.status_code == 201
    assert Decimal(create_resp.data["quantity_in_kg"]) == Decimal("2000.00")
    listing_id = create_resp.data["id"]

    # Other farmer cannot edit
    c2 = _auth_client(f2)
    assert c2.patch(f"/api/stock/{listing_id}/", {"crop_name": "Hacked"}, format="json").status_code in (403, 404)

    # Image upload validation (valid small PNG)
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(20, 83, 45)).save(buf, format="PNG")
    buf.seek(0)
    upload = SimpleUploadedFile("crate.png", buf.read(), content_type="image/png")
    img_resp = c1.post(f"/api/stock/{listing_id}/upload-image/", {"image": upload}, format="multipart")
    assert img_resp.status_code == 201


@pytest.mark.django_db
def test_agmarknet_live_daily_normalization_and_caching(settings):
    settings.AGMARKNET_API_KEY = "test-gov-key"
    settings.MARKET_CACHE_TTL_SECONDS = 600

    mock_resp = Mock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "title": "Current Daily Price of Various Commodities from Various Markets (Mandi)",
        "status": "ok",
        "total": 2,
        "updated_date": "2026-12-15T07:00:56Z",
        "records": [
            {
                "state": "Maharashtra",
                "district": "Pune",
                "market": "Pune(Moshi) ",
                "commodity": "Onion",
                "variety": "Local",
                "grade": "Local",
                "arrival_date": "15/12/2026",
                "min_price": 1500,
                "max_price": 3500,
                "modal_price": 2500,
            },
            {
                "state": "Maharashtra",
                "district": "Nashik",
                "market": "Lasalgaon",
                "commodity": "Onion",
                "variety": "Red",
                "grade": "FAQ",
                "arrival_date": "15/12/2026",
                "min_price": 1800,
                "max_price": 3000,
                "modal_price": 2400,
            },
        ],
    }

    client = APIClient()
    with patch("apps.ai_engine.services.market_provider.requests.get", return_value=mock_resp) as mock_get:
        resp1 = client.get("/api/ai/market-prices/?crop=Onion&state=Maharashtra")
        assert resp1.status_code == 200
        assert resp1.data["is_sample_data"] is False
        assert resp1.data["is_cached"] is False
        assert resp1.data["data_status"] == "live"
        assert len(resp1.data["results"]) == 2
        first = resp1.data["results"][0]
        assert first["mandi_name"] == "Pune(Moshi)"
        assert first["modal_price_per_kg"] == "25.00"
        assert first["min_price_per_quintal"] == "1500.00"
        assert first["arrival_date"] == "2026-12-15"
        assert MarketPrice.objects.filter(is_sample_data=False).count() == 2

        # Second identical request must be served from cache without another upstream call
        resp2 = client.get("/api/ai/market-prices/?crop=Onion&state=Maharashtra")
        assert resp2.status_code == 200
        assert resp2.data["is_cached"] is True
        assert resp2.data["data_status"] == "live_cached"
        assert mock_get.call_count == 1


@pytest.mark.django_db
def test_agmarknet_historical_trends_and_market_analysis(settings):
    settings.AGMARKNET_API_KEY = "test-gov-key"
    settings.GEMINI_API_KEY = ""

    farmer_user = User.objects.create_user(
        email="f_mkt@farm.in", password="Password#123", full_name="Farmer Market", role="farmer"
    )
    FarmerProfile.objects.create(user=farmer_user, district="Nashik", state="Maharashtra")

    def fake_requests_get(url, params=None, headers=None, timeout=15):
        r = Mock()
        r.status_code = 200
        if "35985678-0d79-46b4-9ed6-6f13308a1d24" in url:
            r.json.return_value = {
                "total": 3,
                "updated_date": "2026-12-14T08:00:00Z",
                "records": [
                    {
                        "Arrival_Date": "10/12/2026",
                        "Commodity": "Onion",
                        "District": "Nashik",
                        "Grade": "FAQ",
                        "Market": "Lasalgaon",
                        "Max_Price": "2400",
                        "Min_Price": "1600",
                        "Modal_Price": "2000",
                        "State": "Maharashtra",
                        "Variety": "Red",
                    },
                    {
                        "Arrival_Date": "12/12/2026",
                        "Commodity": "Onion",
                        "District": "Nashik",
                        "Grade": "FAQ",
                        "Market": "Lasalgaon",
                        "Max_Price": "2700",
                        "Min_Price": "1800",
                        "Modal_Price": "2200",
                        "State": "Maharashtra",
                        "Variety": "Red",
                    },
                    {
                        "Arrival_Date": "14/12/2026",
                        "Commodity": "Onion",
                        "District": "Nashik",
                        "Grade": "FAQ",
                        "Market": "Lasalgaon",
                        "Max_Price": "3000",
                        "Min_Price": "2000",
                        "Modal_Price": "2500",
                        "State": "Maharashtra",
                        "Variety": "Red",
                    },
                ],
            }
        else:
            r.json.return_value = {
                "total": 1,
                "updated_date": "2026-12-15T07:00:56Z",
                "records": [
                    {
                        "state": "Maharashtra",
                        "district": "Nashik",
                        "market": "Lasalgaon",
                        "commodity": "Onion",
                        "variety": "Red",
                        "grade": "FAQ",
                        "arrival_date": "15/12/2026",
                        "min_price": 2100,
                        "max_price": 3100,
                        "modal_price": 2600,
                    }
                ],
            }
        return r

    client = _auth_client(farmer_user)
    with patch("apps.ai_engine.services.market_provider.requests.get", side_effect=fake_requests_get):
        trend_resp = client.get("/api/ai/market-trends/?crop=Onion&state=Maharashtra&district=Nashik")
        assert trend_resp.status_code == 200
        assert trend_resp.data["has_historical_data"] is True
        assert trend_resp.data["trend"]["direction"] == "rising"
        assert trend_resp.data["trend"]["pct_change"] == 30.0
        assert len(trend_resp.data["series"]) == 4

        analysis_resp = client.post(
            "/api/ai/market-analysis/",
            {
                "crop_name": "Onion",
                "state": "Maharashtra",
                "district": "Nashik",
                "quality_grade": "grade_b",
                "quantity_kg": 1000,
                "expected_price_per_kg": 27.0,
            },
            format="json",
        )
        assert analysis_resp.status_code == 200
        gov = analysis_resp.data["government_market_data"]
        ai_rec = analysis_resp.data["ai_recommendation"]
        risk = analysis_resp.data["unsold_risk_signals"]
        assert gov["available"] is True
        assert gov["is_sample_data"] is False
        assert gov["matched_mandi"]["modal_price_per_kg"] == "26.00"
        assert ai_rec["is_estimate"] is True
        assert ai_rec["suggested_starting_auction_price_per_kg"] is not None
        assert analysis_resp.data["farmer_price_comparison"]["status"] == "competitive"
        assert "do NOT predict" in risk["prediction_scope_note"]


@pytest.mark.django_db
def test_agmarknet_rate_limit_and_stale_snapshot_fallback(settings):
    settings.AGMARKNET_API_KEY = "test-gov-key"
    client = APIClient()

    # 1. Rate-limited with no prior snapshot -> empty results, NO fake live prices
    rate_resp = Mock()
    rate_resp.status_code = 429
    with patch("apps.ai_engine.services.market_provider.requests.get", return_value=rate_resp):
        resp = client.get("/api/ai/market-prices/?crop=Tomato")
        assert resp.status_code == 200
        assert resp.data["results"] == []
        assert resp.data["is_sample_data"] is False
        assert resp.data["data_status"] == "rate_limited"
        assert resp.data["error"] is not None

    # 2. Timeout when a verified live DB snapshot exists -> returns cached_stale snapshot
    MarketPrice.objects.create(
        crop_name="Tomato",
        variety="Hybrid",
        grade="FAQ",
        mandi_name="Lasalgaon APMC",
        district="Nashik",
        state="Maharashtra",
        arrival_date=timezone.localdate(),
        min_price_per_kg=Decimal("15.00"),
        modal_price_per_kg=Decimal("20.00"),
        max_price_per_kg=Decimal("25.00"),
        source_name="AGMARKNET / data.gov.in (Daily Mandi Feed)",
        is_sample_data=False,
        recorded_at=timezone.now(),
    )
    with patch(
        "apps.ai_engine.services.market_provider.requests.get",
        side_effect=requests.Timeout("timed out"),
    ):
        resp_stale = client.get("/api/ai/market-prices/?crop=Tomato")
        assert resp_stale.status_code == 200
        assert resp_stale.data["data_status"] == "cached_stale"
        assert resp_stale.data["is_cached"] is True
        assert resp_stale.data["is_sample_data"] is False
        assert len(resp_stale.data["results"]) == 1


@pytest.mark.django_db
def test_market_analysis_auth_and_query_validation():
    anon = APIClient()
    assert anon.post("/api/ai/market-analysis/", {"crop_name": "Onion"}, format="json").status_code == 401
    assert anon.get("/api/ai/market-prices/?limit=9999").status_code == 400


@pytest.mark.django_db
def test_integrated_unsold_risk_buyer_demand_and_rescue_notifications(settings):
    settings.AGMARKNET_API_KEY = ""
    settings.GEMINI_API_KEY = ""

    farmer_user = User.objects.create_user(
        email="risk_f@farm.in", password="Password#123", full_name="Risk Farmer", role="farmer"
    )
    farmer = FarmerProfile.objects.create(user=farmer_user, district="Nashik", state="Maharashtra")

    # Matching local food processor with active requirement
    buyer_user = User.objects.create_user(
        email="risk_b@buy.in", password="Password#123", full_name="Risk Buyer", role="buyer"
    )
    buyer = BuyerProfile.objects.create(
        user=buyer_user,
        business_name="Nashik Tomato Processors",
        buyer_type="food_processor",
        city="Nashik",
        district="Nashik",
        state="Maharashtra",
        preferred_crops=["Tomato"],
    )
    BuyerRequirement.objects.create(
        buyer=buyer,
        crop_name="Tomato",
        min_quantity_kg=Decimal("500"),
        max_quantity_kg=Decimal("5000"),
        preferred_quality="processing",
        max_price_per_kg=Decimal("20.00"),
    )

    listing = StockListing.objects.create(
        farmer=farmer,
        crop_name="Tomato",
        quantity=Decimal("1200"),
        unit="kg",
        quality_grade="processing",
        harvest_date=timezone.localdate() - timedelta(days=3),
        location_name="Niphad",
        district="Nashik",
        state="Maharashtra",
        expected_price_per_kg=Decimal("18.00"),
        minimum_acceptable_price=Decimal("15.00"),
        storage_conditions="Open field crates",
    )

    fc = _auth_client(farmer_user)
    resp = fc.post("/api/ai/analyze-stock/", {"stock_listing_id": listing.id}, format="json")
    assert resp.status_code == 201
    assert resp.data["unsold_risk_score"] >= 8
    assert resp.data["recommended_action"] == "food_processor_match"
    assert resp.data["market_demand_context"]["relevant_buyers_count"] >= 1
    assert resp.data["market_demand_context"]["food_processor_count"] >= 1
    assert "NOT a trained ML prediction" in resp.data["confidence_note"]

    # Both farmer URGENCY_ALERT and buyer BUYER_MATCH notifications must be created
    assert Notification.objects.filter(
        user=farmer_user, notification_type=Notification.NotificationType.URGENCY_ALERT
    ).exists()
    assert Notification.objects.filter(
        user=buyer_user, notification_type=Notification.NotificationType.BUYER_MATCH
    ).exists()
