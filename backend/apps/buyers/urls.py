from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import BuyerRequirementViewSet

router = DefaultRouter()
router.register("requirements", BuyerRequirementViewSet, basename="buyer-requirements")

urlpatterns = [
    path("", include(router.urls)),
]
