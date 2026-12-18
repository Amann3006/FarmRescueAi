import json

from channels.generic.websocket import AsyncWebsocketConsumer


class AuctionConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if (
            not user
            or not user.is_authenticated
            or not getattr(user, "is_active", False)
            or getattr(user, "is_suspended", False)
        ):
            await self.close(code=4401)
            return

        self.auction_id = self.scope["url_route"]["kwargs"]["auction_id"]
        self.group_name = f"auction_{self.auction_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def auction_update(self, event):
        await self.send(text_data=json.dumps(event["payload"]))
