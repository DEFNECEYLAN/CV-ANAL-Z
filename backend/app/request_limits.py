from fastapi import HTTPException


class RequestBodyLimit:
    """Bound actual received bytes, including requests without Content-Length."""
    def __init__(self,app,max_bytes=6*1024*1024):
        self.app=app
        self.max_bytes=max_bytes

    async def __call__(self,scope,receive,send):
        if scope["type"]!="http":
            return await self.app(scope,receive,send)
        received=0
        async def bounded_receive():
            nonlocal received
            message=await receive()
            if message["type"]=="http.request":
                received+=len(message.get("body",b""))
                if received>self.max_bytes:
                    raise HTTPException(413,"İstek boyutu sınırı aşıldı.")
            return message
        await self.app(scope,bounded_receive,send)
