from fastapi import FastAPI, Response

app = FastAPI(title="Intone")


@app.get("/api/health")
async def health(response: Response) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    return {"status": "ok", "service": "pratise-intonation"}
