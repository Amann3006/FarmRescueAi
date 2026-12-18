from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers

from apps.buyers.models import BuyerProfile
from apps.farmers.models import Farm, FarmerProfile

from .models import User


class FarmerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = FarmerProfile
        fields = [
            "id",
            "village",
            "taluka",
            "district",
            "state",
            "pincode",
            "kisan_id",
            "preferred_language",
            "bio",
            "payout_upi_or_bank",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class BuyerProfileSerializer(serializers.ModelSerializer):
    buyer_type_display = serializers.CharField(
        source="get_buyer_type_display", read_only=True
    )

    class Meta:
        model = BuyerProfile
        fields = [
            "id",
            "business_name",
            "buyer_type",
            "buyer_type_display",
            "gst_number",
            "city",
            "district",
            "state",
            "pincode",
            "latitude",
            "longitude",
            "preferred_crops",
            "min_order_kg",
            "max_order_kg",
            "verified_business",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "verified_business", "created_at", "updated_at"]


class UserSerializer(serializers.ModelSerializer):
    farmer_profile = FarmerProfileSerializer(read_only=True)
    buyer_profile = BuyerProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "phone",
            "role",
            "is_verified",
            "is_suspended",
            "created_at",
            "farmer_profile",
            "buyer_profile",
        ]
        read_only_fields = ["id", "email", "role", "is_verified", "is_suspended", "created_at"]


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(choices=[User.Role.FARMER, User.Role.BUYER])

    # Farmer fields
    village = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    taluka = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    district = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=120, required=False, default="Maharashtra")
    pincode = serializers.CharField(max_length=12, required=False, allow_blank=True, default="")
    farm_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    storage_facility = serializers.ChoiceField(
        choices=Farm.StorageFacility.choices,
        required=False,
        default=Farm.StorageFacility.SHADED_SHED,
    )

    # Buyer fields
    business_name = serializers.CharField(max_length=180, required=False, allow_blank=True, default="")
    buyer_type = serializers.ChoiceField(
        choices=BuyerProfile.BuyerType.choices,
        required=False,
        default=BuyerProfile.BuyerType.WHOLESALER,
    )
    city = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    gst_number = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    preferred_crops = serializers.ListField(
        child=serializers.CharField(max_length=80), required=False, default=list
    )

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return email

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        role = attrs.get("role")
        if role == User.Role.FARMER:
            if not attrs.get("district", "").strip():
                raise serializers.ValidationError(
                    {"district": "District is required for farmer registration."}
                )
        elif role == User.Role.BUYER:
            if not attrs.get("business_name", "").strip():
                raise serializers.ValidationError(
                    {"business_name": "Business name is required for buyer registration."}
                )
            if not attrs.get("city", "").strip() and not attrs.get("district", "").strip():
                raise serializers.ValidationError(
                    {"city": "City or district is required for buyer registration."}
                )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data["role"]
        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            full_name=validated_data["full_name"].strip(),
            phone=validated_data.get("phone", "").strip(),
            role=role,
            is_verified=True,
        )

        if role == User.Role.FARMER:
            district = validated_data.get("district", "").strip()
            state = validated_data.get("state", "Maharashtra").strip() or "Maharashtra"
            farmer_profile = FarmerProfile.objects.create(
                user=user,
                village=validated_data.get("village", "").strip(),
                taluka=validated_data.get("taluka", "").strip(),
                district=district,
                state=state,
                pincode=validated_data.get("pincode", "").strip(),
            )
            farm_name = validated_data.get("farm_name", "").strip() or f"{user.full_name}'s Farm"
            Farm.objects.create(
                farmer=farmer_profile,
                name=farm_name,
                location_name=validated_data.get("village", "").strip() or district,
                district=district,
                state=state,
                storage_facility=validated_data.get(
                    "storage_facility", Farm.StorageFacility.SHADED_SHED
                ),
            )
        elif role == User.Role.BUYER:
            city = validated_data.get("city", "").strip() or validated_data.get("district", "").strip()
            district = validated_data.get("district", "").strip() or city
            state = validated_data.get("state", "Maharashtra").strip() or "Maharashtra"
            BuyerProfile.objects.create(
                user=user,
                business_name=validated_data.get("business_name", "").strip(),
                buyer_type=validated_data.get(
                    "buyer_type", BuyerProfile.BuyerType.WHOLESALER
                ),
                gst_number=validated_data.get("gst_number", "").strip(),
                city=city,
                district=district,
                state=state,
                pincode=validated_data.get("pincode", "").strip(),
                preferred_crops=validated_data.get("preferred_crops", []),
            )
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        email = attrs.get("email", "").strip().lower()
        password = attrs.get("password", "")
        user = authenticate(username=email, password=password)
        if not user:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is inactive.")
        if user.is_suspended:
            reason = user.suspension_reason or "Account suspended by administrator."
            raise serializers.ValidationError(reason)
        attrs["user"] = user
        return attrs


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    farmer_profile = FarmerProfileSerializer(required=False, partial=True)
    buyer_profile = BuyerProfileSerializer(required=False, partial=True)
