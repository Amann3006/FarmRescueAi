from rest_framework import serializers

from .models import Farm


class FarmSerializer(serializers.ModelSerializer):
    storage_facility_display = serializers.CharField(
        source="get_storage_facility_display", read_only=True
    )

    class Meta:
        model = Farm
        fields = [
            "id",
            "name",
            "location_name",
            "district",
            "state",
            "latitude",
            "longitude",
            "area_acres",
            "soil_type",
            "storage_facility",
            "storage_facility_display",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
