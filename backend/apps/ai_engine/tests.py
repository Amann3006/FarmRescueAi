from datetime import timedelta
from decimal import Decimal
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.buyers.models import BuyerProfile
from apps.farmers.models import FarmerProfile
from apps.stock.models import CropCategory, StockListing


def _auth_client(user: User) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.mark.django_db
def test_ai_fallback_and_price_recommendation_labels():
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
