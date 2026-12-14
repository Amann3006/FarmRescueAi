from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("email", "full_name", "role", "is_verified", "is_suspended", "created_at")
    list_filter = ("role", "is_verified", "is_suspended", "is_active")
    search_fields = ("email", "full_name", "phone")
    ordering = ("-created_at",)
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Personal Info", {"fields": ("full_name", "phone", "role")}),
        (
            "Status & Permissions",
            {
                "fields": (
                    "is_active",
                    "is_verified",
                    "is_suspended",
                    "suspension_reason",
                    "is_staff",
                    "is_superuser",
                )
            },
        ),
        ("Important Dates", {"fields": ("last_login", "created_at")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "full_name", "phone", "role", "password1", "password2"),
            },
        ),
    )
