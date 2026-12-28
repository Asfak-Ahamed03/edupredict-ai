"""Evaluate the same modelling approach on REAL data: UCI dataset 697,
"Predict Students' Dropout and Academic Success" (4,424 students, 36 features).
https://archive.ics.uci.edu/dataset/697

This is your report's "real-world validation" section. It is separate from
the app model because UCI 697 doesn't contain the features the app collects
(no attendance, no per-assessment scores). Be explicit about that in your
write-up.

Target: Dropout = 1, Enrolled/Graduate = 0.

Usage (needs internet the first time; caches to ml/data/uci_697.csv):
    python -m ml.uci_experiment
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import shap
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

HERE = Path(__file__).parent
CACHE = HERE / "data" / "uci_697.csv"
OUT = HERE / "artifacts" / "uci_results.json"


def load() -> pd.DataFrame:
    if CACHE.exists():
        return pd.read_csv(CACHE)
    from ucimlrepo import fetch_ucirepo
    ds = fetch_ucirepo(id=697)
    df = pd.concat([ds.data.features, ds.data.targets], axis=1)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(CACHE, index=False)
    return df


def main(seed: int = 42) -> None:
    df = load()
    target_col = df.columns[-1]
    y = (df[target_col] == "Dropout").astype(int)
    X = df.drop(columns=[target_col])
    print(f"{len(df)} students, {X.shape[1]} features, dropout rate {y.mean():.1%}")

    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=seed)
    models = {
        "logistic_regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
        "random_forest": RandomForestClassifier(n_estimators=400, min_samples_leaf=3, random_state=seed, n_jobs=-1),
        "gradient_boosting": GradientBoostingClassifier(random_state=seed),
    }
    cv = StratifiedKFold(5, shuffle=True, random_state=seed)
    results = {}
    for name, m in models.items():
        s = cross_val_score(m, X_tr, y_tr, cv=cv, scoring="roc_auc")
        results[name] = {"cv_roc_auc": round(s.mean(), 4), "cv_std": round(s.std(), 4)}
        print(f"  {name:22s} CV ROC-AUC {s.mean():.3f} ± {s.std():.3f}")

    best = max(results, key=lambda k: results[k]["cv_roc_auc"])
    model = models[best].fit(X_tr, y_tr)
    proba = model.predict_proba(X_te)[:, 1]
    results["selected"] = best
    results["test_roc_auc"] = round(roc_auc_score(y_te, proba), 4)
    print(f"\nSelected {best}: test ROC-AUC {results['test_roc_auc']:.3f}")
    print(classification_report(y_te, (proba >= 0.5).astype(int), target_names=["Not dropout", "Dropout"]))

    # Global SHAP importance (mean |SHAP|) on a sample of the test set
    bg = shap.maskers.Independent(X_tr.sample(min(100, len(X_tr)), random_state=seed))
    explainer = shap.Explainer(lambda d: model.predict_proba(pd.DataFrame(d, columns=X.columns))[:, 1], bg)
    sv = explainer(X_te.sample(min(200, len(X_te)), random_state=seed))
    importance = pd.Series(np.abs(sv.values).mean(0), index=X.columns).sort_values(ascending=False)
    print("Top 10 features by mean |SHAP|:\n", importance.head(10).round(4).to_string())
    results["top_features"] = importance.head(10).round(4).to_dict()

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(results, indent=2))
    print(f"\nSaved -> {OUT}")


if __name__ == "__main__":
    main()
