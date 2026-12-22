import asyncio

from httpx2 import ASGITransport, AsyncClient

from app.main import app


async def get_health():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.get("/api/health")


def test_health():
    response = asyncio.run(get_health())
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "pratise-intonation"}
    assert response.headers["cache-control"] == "no-store"
