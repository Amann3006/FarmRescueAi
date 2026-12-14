from django.contrib import admin

from .models import Farm, FarmerProfile


@admin.register(FarmerProfile)
class FarmerProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "village", "district", "state", "created_at")
    search_fields = ("user__email", "user__full_name", "district", "village")
    list_filter = ("state", "district")


@admin.register(Farm)
class FarmAdmin(admin.ModelAdmin):
    list_display = ("name", "farmer", "district", "area_acres", "storage_facility")
    list_filter = ("storage_facility", "state")
    search_fields = ("name", "district", "farmer__user__full_name")
