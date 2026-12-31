"""Unmask API: shared results, statistics, the classifier and an optional LLM check."""
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, select

from .classifier import classify
from .config import settings
from .db import Base, Finding, Scan, Session, engine
from .limits import Limiter
from .llm import LLMError, second_opinion

Pattern = Literal["false_urgency", "basket_sneaking", "confirm_shaming", "drip_pricing",
                  "subscription_trap", "forced_action", "interface_interference"]
Site = Annotated[str, StringConstraints(to_lower=True, max_length=253, pattern=r"^([a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+$")]
shares, asks = Limiter(settings.shares_per_ip_per_hour), Limiter(settings.ai_per_ip_per_hour)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    async with httpx.AsyncClient() as client:
        app.state.http = client
        yield


app = FastAPI(title="Unmask", description="Dark pattern detection API", lifespan=lifespan)
# The extension calls from its own origin. There are no cookies or logins to protect.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


class TextIn(BaseModel):
    text: str = Field(min_length=2, max_length=500)


class ExplainIn(TextIn):
    pattern: Pattern


class FindingIn(BaseModel):
    pattern: Pattern
    source: Literal["rule", "ai"]
    confidence: Literal["high", "medium"]


class ScanIn(BaseModel):
    site: Site
    checked: int = Field(ge=0, le=100_000)
    patterns: list[FindingIn] = Field(max_length=200)


def limit(limiter: Limiter, request: Request):
    if not limiter.allow(request.client.host if request.client else "unknown"):
        raise HTTPException(429, "Too many requests. Try again later.")


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/config")
def config():
    return {"llm": settings.llm}


@app.post("/api/classify")
def classify_text(body: TextIn):
    return classify(body.text)


@app.post("/api/explain")
async def explain(body: ExplainIn, request: Request):
    if not settings.llm:
        raise HTTPException(503, "The AI check is not set up on this server.")
    limit(asks, request)
    try:
        return await second_opinion(request.app.state.http, body.text, body.pattern)
    except LLMError:
        raise HTTPException(502, "The AI check did not finish. Try again.")


@app.post("/api/scans", status_code=201)
def share(body: ScanIn, request: Request):
    limit(shares, request)
    with Session.begin() as db:
        scan = Scan(site=body.site.removeprefix("www."), checked=body.checked,
                    findings=[Finding(**f.model_dump()) for f in body.patterns])
        db.add(scan)
        db.flush()
        return {"id": scan.id}


@app.get("/api/stats")
def stats():
    with Session() as db:
        total, sites = db.execute(select(func.count(Scan.id), func.count(func.distinct(Scan.site)))).one()
        found = db.scalar(select(func.count(Finding.id)))
        patterns = db.execute(select(Finding.pattern, func.count()).group_by(Finding.pattern).order_by(func.count().desc())).all()
        scans = func.count(func.distinct(Scan.id))
        top = db.execute(select(Scan.site, scans, func.count(Finding.id)).outerjoin(Finding)
                         .group_by(Scan.site).order_by(func.count(Finding.id).desc(), Scan.site).limit(10)).all()
    return {"scans": total, "sites": sites, "findings": found,
            "patterns": [{"pattern": p, "count": n} for p, n in patterns],
            "top": [{"site": s, "scans": n, "findings": f} for s, n, f in top]}


root = Path(__file__).resolve().parents[2]
app.mount("/demo", StaticFiles(directory=root / "demo-shop", html=True), name="demo")
if (root / "dashboard" / "dist").is_dir():
    app.mount("/", StaticFiles(directory=root / "dashboard" / "dist", html=True), name="dashboard")
