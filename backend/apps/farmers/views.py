from rest_framework import viewsets

from apps.accounts.permissions import IsFarmer

from .models import Farm, FarmerProfile
from .serializers import FarmSerializer


class FarmViewSet(viewsets.ModelViewSet):
    serializer_class = FarmSerializer
    permission_classes = [IsFarmer]

    def get_queryset(self):
        return Farm.objects.filter(farmer__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = FarmerProfile.objects.get_or_create(
            user=self.request.user,
            defaults={"district": "Pune", "state": "Maharashtra"},
        )
        serializer.save(farmer=profile)
