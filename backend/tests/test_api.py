import asyncio
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import main
from app.classifier import classify
from app.config import Settings
from app.limits import Limiter
from app.llm import LLMError, second_opinion


@pytest.fixture
def client():
    with TestClient(main.app) as c:
        yield c


def test_scores_match_training():
    cases = json.loads((Path(__file__).parents[2] / "core/parity.json").read_text(encoding="utf-8"))
    for text, score in cases:
        assert classify(text)["score"] == pytest.approx(score, abs=0.01), text


def test_classify(client):
    assert client.post("/api/classify", json={"text": "Hurry, only 2 left!"}).json()["flagged"] is True
    assert client.post("/api/classify", json={"text": "Add to cart"}).json()["flagged"] is False
    assert client.post("/api/classify", json={"text": "₹₹ ???"}).status_code == 200


def test_share_and_stats(client):
    f = {"pattern": "drip_pricing", "source": "rule", "confidence": "high"}
    assert client.post("/api/scans", json={"site": "www.Shop.example", "checked": 90, "patterns": [f, f]}).status_code == 201
    assert client.post("/api/scans", json={"site": "shop.example", "checked": 10, "patterns": []}).status_code == 201
    s = client.get("/api/stats").json()
    assert (s["scans"], s["sites"], s["findings"]) == (2, 1, 2)
    assert s["patterns"] == [{"pattern": "drip_pricing", "count": 2}]
    assert s["top"] == [{"site": "shop.example", "scans": 2, "findings": 2}]


@pytest.mark.parametrize("bad", [
    {"site": "<script>", "checked": 1, "patterns": []},
    {"site": "a.com/path?user=1", "checked": 1, "patterns": []},
    {"site": "a.com", "checked": 1, "patterns": [{"pattern": "made_up", "source": "ai", "confidence": "high"}]},
])
def test_bad_shares_are_rejected(client, bad):
    assert client.post("/api/scans", json=bad).status_code == 422


def test_explain_needs_setup(client):
    assert client.post("/api/explain", json={"text": "Only 1 left", "pattern": "false_urgency"}).status_code == 503


def opinion(*replies):
    left = iter(replies)
    client = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: next(left)))
    return asyncio.run(second_opinion(client, "Only 1 left", "false_urgency"))


def test_llm_reply_is_checked():
    ok = httpx.Response(200, json={"result": {"response": 'Sure: {"verdict":"Unclear","reason":"Stock may be real."}'}})
    bad = httpx.Response(200, json={"result": {"response": "no idea"}})
    assert opinion(bad, ok).verdict == "unclear"
    with pytest.raises(LLMError):
        opinion(bad, bad)
    with pytest.raises(LLMError):
        opinion(httpx.Response(500))


def test_limiter():
    lim = Limiter(2, 10)
    assert [lim.allow("a", t) for t in (0, 1, 2, 11)] == [True, True, False, True]


def test_postgres_links_work():
    assert Settings(database_url="postgres://u:p@h/db").db == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="").db.startswith("sqlite")
