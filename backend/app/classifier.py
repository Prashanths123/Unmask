"""The trained model in plain Python: the same maths as core/classifier.js.
The server needs no scikit-learn, which keeps it small and quick to start."""
import json
import math
import re
from collections import Counter
from pathlib import Path

MODEL = json.loads((Path(__file__).resolve().parents[2] / "core" / "model.json").read_text(encoding="utf-8"))
TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?|[0-9]+|[%!?:$£€₹]")


def tokens(text: str) -> list[str]:
    return ["0" if t[0].isdigit() else t for t in TOKEN.findall(text.lower().replace("’", "'"))]


def classify(text: str) -> dict:
    words = tokens(text)
    terms = MODEL["terms"]
    counts = Counter(t for t in [*words, *map(" ".join, zip(words, words[1:]))] if t in terms)
    weights = {t: (1 + math.log(n)) * terms[t][0] for t, n in counts.items()}
    norm = math.hypot(*weights.values()) or 1
    raw = [b + sum(w / norm * terms[t][c + 1] for t, w in weights.items()) for c, b in enumerate(MODEL["bias"])]
    top = max(raw)
    exps = [math.exp(z - top) for z in raw]
    probs = dict(zip(MODEL["classes"], (e / sum(exps) for e in exps)))
    score = 1 - probs.pop(MODEL["clean"])
    trusted = len(words) > 1 and sum(w in terms for w in words) / len(words) >= 0.6
    return {"category": max(probs, key=probs.get), "score": round(score, 4), "flagged": trusted and score >= MODEL["threshold"]}
