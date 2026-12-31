"""Train, measure and export the text classifier.

    python ml/train.py

Writes core/model.json (used by the browser and the API) and core/metrics.json.
"""
import json
import re
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, precision_recall_fscore_support, roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline

ROOT = Path(__file__).resolve().parents[1]
CLEAN = "Not Dark Pattern"
THRESHOLD = 0.8  # flag a text only when the model is at least this sure
TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?|[0-9]+|[%!?:$£€₹]")


def tokens(text: str) -> list[str]:
    """Lower-case words. Every number becomes 0, so 'Only 3 left' and 'Only 7 left' match."""
    return ["0" if t[0].isdigit() else t for t in TOKEN.findall(text.lower().replace("’", "'"))]


def make_model():
    return make_pipeline(
        TfidfVectorizer(tokenizer=str.split, token_pattern=None, lowercase=False,
                        sublinear_tf=True, ngram_range=(1, 2), min_df=2, max_features=2500),
        LogisticRegression(C=10, max_iter=3000, class_weight="balanced"),
    )


def load() -> pd.DataFrame:
    df = pd.read_csv(ROOT / "ml/data/dataset.tsv", sep="\t").dropna()
    # Too few examples to learn from (16 in total). Rules cover these instead.
    df = df[~df["Pattern Category"].isin(["Sneaking", "Forced Action"])].reset_index(drop=True)
    df["norm"] = df["text"].map(lambda t: " ".join(tokens(t)))
    return df


def everyday() -> pd.DataFrame:
    """Hand-written ordinary shop text. The public dataset has few prices, ratings and
    dates, so a model trained on it alone flags things like '57% off'."""
    lines = (ROOT / "ml/data/everyday_train.txt").read_text(encoding="utf-8").splitlines()
    out = pd.DataFrame({"text": [t for t in lines if t.strip()]})
    out["Pattern Category"] = CLEAN
    out["norm"] = out["text"].map(lambda t: " ".join(tokens(t)))
    return out


def fit(df: pd.DataFrame, extra: pd.DataFrame | None):
    """Everyday lines count three times, because real pages are mostly ordinary text."""
    parts = [df] + ([extra] * 3 if extra is not None else [])
    both = pd.concat(parts)
    return make_model().fit(both["norm"], both["Pattern Category"])


def everyday_check(df: pd.DataFrame, extra: pd.DataFrame | None) -> dict:
    """A separate hand-written test: none of these lines are used in training."""
    test = pd.read_csv(ROOT / "ml/data/everyday_test.tsv", sep="\t")
    model = fit(df, extra)
    proba = model.predict_proba(test["text"].map(lambda t: " ".join(tokens(t))))
    flagged = 1 - proba[:, list(model.classes_).index(CLEAN)] >= THRESHOLD
    clean = test["label"] == 0
    return {"clean_lines": int(clean.sum()), "false_alarms": int((flagged & clean).sum()),
            "dark_lines": int((~clean).sum()), "caught": int((flagged & ~clean).sum())}


def evaluate(df: pd.DataFrame, extra: pd.DataFrame) -> dict:
    """5-fold test. A page never appears in both sides, and neither does a repeated phrase."""
    y = df["Pattern Category"]
    score, guess = np.zeros(len(df)), np.empty(len(df), dtype=object)
    for train, test in GroupKFold(5).split(df, groups=df["page_id"]):
        seen = set(df["norm"].iloc[test])
        train = train[~df["norm"].iloc[train].isin(seen)]
        model = fit(df.iloc[train], extra[~extra["norm"].isin(seen)])
        proba = model.predict_proba(df["norm"].iloc[test])
        score[test] = 1 - proba[:, list(model.classes_).index(CLEAN)]
        guess[test] = model.classes_[proba.argmax(axis=1)]
    truth = (y != CLEAN).astype(int)
    p, r, f, _ = precision_recall_fscore_support(truth, score >= THRESHOLD, average="binary")
    report = classification_report(y, guess, output_dict=True)
    return {
        "examples": len(df), "pages": int(df["page_id"].nunique()), "threshold": THRESHOLD,
        "precision": round(p, 3), "recall": round(r, 3), "f1": round(f, 3),
        "auc": round(roc_auc_score(truth, score), 3),
        "categories": {k: {"precision": round(v["precision"], 3), "recall": round(v["recall"], 3), "examples": int(v["support"])}
                       for k, v in report.items() if k in set(y)},
        "everyday": everyday_check(df, extra),
        "everyday_without_extra_data": everyday_check(df, None),
    }


def export(df: pd.DataFrame, extra: pd.DataFrame) -> dict:
    model = fit(df, extra)
    # A sample of scores, so the tests can prove that JavaScript gives the same answers.
    sample = df.sample(60, random_state=1)
    scores = 1 - model.predict_proba(sample["norm"])[:, list(model.classes_).index(CLEAN)]
    (ROOT / "core/parity.json").write_text(json.dumps([[t, round(float(s), 4)] for t, s in zip(sample["text"], scores)], ensure_ascii=False))
    vec, clf = model[0], model[1]
    terms = {t: [round(float(vec.idf_[i]), 3), *(round(float(c), 3) for c in clf.coef_[:, i])]
             for t, i in sorted(vec.vocabulary_.items())}
    return {"classes": list(clf.classes_), "clean": CLEAN, "threshold": THRESHOLD,
            "bias": [round(float(b), 4) for b in clf.intercept_], "terms": terms}


if __name__ == "__main__":
    data, extra = load(), everyday()
    metrics = evaluate(data, extra)
    (ROOT / "core/metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    (ROOT / "core/model.json").write_text(json.dumps(export(data, extra), separators=(",", ":"), ensure_ascii=False))
    print(json.dumps(metrics, indent=2))
