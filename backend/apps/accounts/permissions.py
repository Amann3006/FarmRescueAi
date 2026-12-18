from rest_framework import permissions


class IsActiveNonSuspended(permissions.BasePermission):
    message = "Your account is suspended or inactive."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_suspended
        )


class IsFarmer(permissions.BasePermission):
    message = "Only farmer accounts can perform this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_suspended
            and user.role == "farmer"
        )


class IsBuyer(permissions.BasePermission):
    message = "Only buyer accounts can perform this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_suspended
            and user.role == "buyer"
        )


class IsAdminUserRole(permissions.BasePermission):
    message = "Administrator privileges required."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and not user.is_suspended
            and (user.role == "admin" or user.is_staff)
        )
