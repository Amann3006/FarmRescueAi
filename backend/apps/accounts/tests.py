import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User


@pytest.mark.django_db
def test_farmer_registration_login_and_profile():
    client = APIClient()
    register_url = reverse("auth-register")
    resp = client.post(
        register_url,
        {
            "email": "ramesh@farm.in",
            "password": "StrongPassword#2026",
            "full_name": "Ramesh Patil",
            "phone": "9876543210",
            "role": "farmer",
            "village": "Niphad",
            "district": "Nashik",
            "state": "Maharashtra",
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.data["user"]["role"] == "farmer"
    assert resp.data["user"]["farmer_profile"]["district"] == "Nashik"
    assert "access" in resp.data["tokens"]

    # Login
    login_resp = client.post(
        reverse("auth-login"),
        {"email": "ramesh@farm.in", "password": "StrongPassword#2026"},
        format="json",
    )
    assert login_resp.status_code == 200
    token = login_resp.data["tokens"]["access"]

    # Protected profile
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    prof_resp = client.get(reverse("auth-profile"))
    assert prof_resp.status_code == 200
    assert prof_resp.data["email"] == "ramesh@farm.in"

    # Farmer cannot access buyer requirements endpoint
    buyer_req_resp = client.get("/api/buyers/requirements/")
    assert buyer_req_resp.status_code == 403


@pytest.mark.django_db
def test_buyer_registration_and_role_isolation():
    client = APIClient()
    resp = client.post(
        reverse("auth-register"),
        {
            "email": "procure@freshfoods.in",
            "password": "StrongPassword#2026",
            "full_name": "Ananya Deshmukh",
            "role": "buyer",
            "business_name": "Sahyadri Foods Pvt Ltd",
            "buyer_type": "food_processor",
            "city": "Pune",
            "district": "Pune",
            "state": "Maharashtra",
            "preferred_crops": ["Tomato", "Onion"],
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.data["user"]["buyer_profile"]["business_name"] == "Sahyadri Foods Pvt Ltd"
    token = resp.data["tokens"]["access"]

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    # Buyer cannot access farmer farms endpoint
    assert client.get("/api/farmers/farms/").status_code == 403
    # Buyer can create requirement
    req_resp = client.post(
        "/api/buyers/requirements/",
        {
            "crop_name": "Tomato",
            "min_quantity_kg": "500.00",
            "max_quantity_kg": "5000.00",
            "preferred_quality": "processing",
        },
        format="json",
    )
    assert req_resp.status_code == 201


@pytest.mark.django_db
def test_suspended_user_cannot_login():
    user = User.objects.create_user(
        email="blocked@example.com",
        password="StrongPassword#2026",
        full_name="Blocked User",
        role=User.Role.BUYER,
        is_suspended=True,
        suspension_reason="Suspicious bidding activity",
    )
    assert user.is_suspended
    client = APIClient()
    resp = client.post(
        reverse("auth-login"),
        {"email": "blocked@example.com", "password": "StrongPassword#2026"},
        format="json",
    )
    assert resp.status_code == 400
