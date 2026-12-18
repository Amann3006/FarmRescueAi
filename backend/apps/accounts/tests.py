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


@pytest.mark.django_db
def test_partial_profile_update_and_suspended_token_blocked():
    client = APIClient()
    reg = client.post(
        reverse("auth-register"),
        {
            "email": "partial_farmer@farm.in",
            "password": "StrongPassword#2026",
            "full_name": "Suresh Kale",
            "role": "farmer",
            "district": "Satara",
            "state": "Maharashtra",
        },
        format="json",
    )
    assert reg.status_code == 201
    token = reg.data["tokens"]["access"]

    # Partial nested farmer_profile update without district must succeed
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    patch_resp = client.patch(
        reverse("auth-profile"),
        {"farmer_profile": {"bio": "Organic tomato grower"}},
        format="json",
    )
    assert patch_resp.status_code == 200
    assert patch_resp.data["farmer_profile"]["bio"] == "Organic tomato grower"
    assert patch_resp.data["farmer_profile"]["district"] == "Satara"

    # Suspending user blocks existing JWT on protected endpoints
    user = User.objects.get(email="partial_farmer@farm.in")
    user.is_suspended = True
    user.save()
    assert client.get(reverse("auth-profile")).status_code == 403


@pytest.mark.django_db
def test_logout_revokes_refresh_token():
    client = APIClient()
    reg = client.post(
        reverse("auth-register"),
        {
            "email": "logout_user@farm.in",
            "password": "StrongPassword#2026",
            "full_name": "Logout User",
            "role": "farmer",
            "district": "Nashik",
            "state": "Maharashtra",
        },
        format="json",
    )
    assert reg.status_code == 201
    access = reg.data["tokens"]["access"]
    refresh = reg.data["tokens"]["refresh"]

    # Unauthenticated logout without Authorization header must fail with 401
    unauth_logout = APIClient().post(reverse("auth-logout"), {"refresh": refresh}, format="json")
    assert unauth_logout.status_code == 401

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    logout_resp = client.post(reverse("auth-logout"), {"refresh": refresh}, format="json")
    assert logout_resp.status_code == 200

    # Revoked refresh token cannot be used to mint a new access token
    refresh_resp = APIClient().post(reverse("auth-refresh"), {"refresh": refresh}, format="json")
    assert refresh_resp.status_code == 401
