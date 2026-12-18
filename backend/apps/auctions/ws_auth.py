from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import User


@database_sync_to_async
def get_user_from_ticket(ticket_str: str):
    try:
        signer = TimestampSigner(salt="farmrescue-ws")
        user_id = int(signer.unsign(ticket_str, max_age=60))
        return User.objects.get(id=user_id, is_active=True, is_suspended=False)
    except (BadSignature, SignatureExpired, ValueError, User.DoesNotExist):
        return AnonymousUser()


@database_sync_to_async
def get_user_from_token(token_str: str):
    try:
        token = AccessToken(token_str)
        user_id = token.get("user_id")
        return User.objects.get(id=user_id, is_active=True, is_suspended=False)
    except Exception:
        return AnonymousUser()


class JwtQueryAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode("utf-8")
        params = parse_qs(query_string)
        ticket_list = params.get("ticket")
        token_list = params.get("token")
        if ticket_list:
            scope["user"] = await get_user_from_ticket(ticket_list[0])
        elif token_list:
            scope["user"] = await get_user_from_token(token_list[0])
        else:
            scope["user"] = AnonymousUser()
        return await super().__call__(scope, receive, send)


def JwtAuthMiddlewareStack(inner):
    return JwtQueryAuthMiddleware(inner)
