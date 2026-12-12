import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline


def detect_anomalies(df, contamination=0.05, n_estimators=200,
                     x_feature=None, y_feature=None):
    """Fit Isolation Forest on numeric columns and return chart/table data."""
    if df.shape[1] == 0:
        raise ValueError("The dataset has no columns.")

    numeric = df.select_dtypes(include=[np.number]).copy()
    # Convert numeric-looking text columns as well, without treating labels as features.
    for column in df.columns:
        if column not in numeric.columns:
            converted = pd.to_numeric(df[column], errors="coerce")
            if converted.notna().sum() >= max(3, int(len(df) * 0.5)):
                numeric[column] = converted

    numeric = numeric.replace([np.inf, -np.inf], np.nan)
    numeric = numeric.dropna(axis=1, how="all")
    if numeric.shape[1] == 0:
        raise ValueError("No usable numeric columns were found. Include at least one numeric feature.")
    usable = [col for col in numeric.columns if numeric[col].nunique(dropna=True) > 1]
    if not usable:
        raise ValueError("Numeric features must contain more than one distinct value.")
    numeric = numeric[usable]

    # Keep the original row order and fill missing numeric values with each column's median.
    pipeline = make_pipeline(
        SimpleImputer(strategy="median"),
        IsolationForest(
            n_estimators=n_estimators,
            contamination=contamination,
            random_state=42,
            n_jobs=-1,
        ),
    )
    labels = pipeline.fit_predict(numeric)
    model = pipeline.named_steps["isolationforest"]
    imputed = pipeline.named_steps["simpleimputer"].transform(numeric)
    scores = model.decision_function(imputed)

    x_feature = x_feature if x_feature in numeric.columns else numeric.columns[0]
    y_feature = y_feature if y_feature in numeric.columns else (
        numeric.columns[1] if len(numeric.columns) > 1 else numeric.columns[0]
    )
    x_index = list(numeric.columns).index(x_feature)
    y_index = list(numeric.columns).index(y_feature)

    # JSON-safe display values. The model still uses every usable numeric feature.
    plot_x = imputed[:, x_index].astype(float).tolist()
    plot_y = imputed[:, y_index].astype(float).tolist()
    is_anomaly = (labels == -1)
    display = df.copy()
    display["anomaly_label"] = np.where(is_anomaly, "Anomaly", "Normal")
    display["anomaly_score"] = scores
    display["anomaly_score"] = display["anomaly_score"].round(6)

    rows = []
    for idx in range(len(df)):
        original = {}
        for col in df.columns:
            value = df.iloc[idx][col]
            if pd.isna(value):
                original[str(col)] = None
            elif isinstance(value, (np.integer,)):
                original[str(col)] = int(value)
            elif isinstance(value, (np.floating, float)):
                original[str(col)] = float(value) if np.isfinite(value) else None
            else:
                original[str(col)] = str(value)
        original["anomaly_label"] = "Anomaly" if is_anomaly[idx] else "Normal"
        original["anomaly_score"] = float(round(scores[idx], 6))
        rows.append(original)

    anomaly_count = int(is_anomaly.sum())
    return {
        "total": int(len(df)),
        "anomalies": anomaly_count,
        "normal": int(len(df) - anomaly_count),
        "anomaly_rate": round(anomaly_count / len(df) * 100, 2),
        "features": [str(c) for c in numeric.columns],
        "x_feature": str(x_feature),
        "y_feature": str(y_feature),
        "plot": {
            "x": plot_x,
            "y": plot_y,
            "labels": ["Anomaly" if flag else "Normal" for flag in is_anomaly],
            "scores": [float(round(s, 6)) for s in scores],
        },
        "rows": rows,
    }
