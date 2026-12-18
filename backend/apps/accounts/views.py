from django.core.signing import TimestampSigner
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.buyers.models import BuyerProfile
from apps.farmers.models import FarmerProfile

from .models import User
from .permissions import IsActiveNonSuspended
from .serializers import (
    BuyerProfileSerializer,
    FarmerProfileSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)


def _issue_tokens_for_user(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["email"] = user.email
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        tokens = _issue_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user).data,
                "tokens": tokens,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        tokens = _issue_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user).data,
                "tokens": tokens,
            },
            status=status.HTTP_200_OK,
        )


class ProfileView(APIView):
    permission_classes = [IsActiveNonSuspended]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = request.user
        if "full_name" in data:
            cleaned_name = data["full_name"].strip()
            if cleaned_name:
                user.full_name = cleaned_name
        if "phone" in data:
            user.phone = data["phone"].strip()
        user.save()

        if user.role == User.Role.FARMER and "farmer_profile" in data:
            profile, _ = FarmerProfile.objects.get_or_create(
                user=user, defaults={"district": "Pune", "state": "Maharashtra"}
            )
            fp_data = request.data.get("farmer_profile", {})
            fp_serializer = FarmerProfileSerializer(
                profile, data=fp_data, partial=True
            )
            fp_serializer.is_valid(raise_exception=True)
            fp_serializer.save()

        if user.role == User.Role.BUYER and "buyer_profile" in data:
            profile, _ = BuyerProfile.objects.get_or_create(
                user=user,
                defaults={
                    "business_name": user.full_name,
                    "city": "Pune",
                    "district": "Pune",
                    "state": "Maharashtra",
                },
            )
            bp_data = request.data.get("buyer_profile", {})
            bp_serializer = BuyerProfileSerializer(
                profile, data=bp_data, partial=True
            )
            bp_serializer.is_valid(raise_exception=True)
            bp_serializer.save()

        user.refresh_from_db()
        return Response(UserSerializer(user).data)


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"detail": "Refresh token is required for revocation."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except TokenError:
            return Response(
                {"detail": "Invalid or already revoked refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"detail": "Signed out and refresh token revoked."}, status=status.HTTP_200_OK)


class WebSocketTicketView(APIView):
    permission_classes = [IsActiveNonSuspended]

    def post(self, request):
        signer = TimestampSigner(salt="farmrescue-ws")
        ticket = signer.sign(str(request.user.id))
        return Response({"ticket": ticket, "expires_in_seconds": 60})
