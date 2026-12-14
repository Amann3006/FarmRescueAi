from rest_framework import viewsets

from apps.accounts.permissions import IsBuyer

from .models import BuyerProfile, BuyerRequirement
from .serializers import BuyerRequirementSerializer


class BuyerRequirementViewSet(viewsets.ModelViewSet):
    serializer_class = BuyerRequirementSerializer
    permission_classes = [IsBuyer]

    def get_queryset(self):
        return BuyerRequirement.objects.filter(buyer__user=self.request.user)

    def perform_create(self, serializer):
        profile, _ = BuyerProfile.objects.get_or_create(
            user=self.request.user,
            defaults={
                "business_name": self.request.user.full_name,
                "city": "Pune",
                "district": "Pune",
                "state": "Maharashtra",
            },
        )
        serializer.save(buyer=profile)
