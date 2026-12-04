from datetime import datetime, timedelta, timezone
from typing import List

import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field
from sklearn.ensemble import IsolationForest, RandomForestRegressor

app = FastAPI(
    title="BMS2 ML Analytics Microservice",
    description="Unsupervised anomaly detection (IsolationForest) & 24-hour energy demand forecasting (RandomForestRegressor).",
    version="0.1.0",
)


class ReadingPoint(BaseModel):
    device_id: int = Field(..., gt=0)
    value_kwh: float = Field(..., ge=0.0)
    measured_at: datetime


class AnomalyBatchRequest(BaseModel):
    readings: List[ReadingPoint]
    baseline_kwh: List[float] = Field(default_factory=list)


class AnomalyResult(BaseModel):
    device_id: int
    value_kwh: float
    measured_at: datetime
    is_anomaly: bool
    anomaly_score: float


class ForecastHistoryPoint(BaseModel):
    measured_at: datetime
    value_kwh: float = Field(..., ge=0.0)


class ForecastRequest(BaseModel):
    device_id: int = Field(..., gt=0)
    history: List[ForecastHistoryPoint]
    horizon_hours: int = Field(default=24, ge=1, le=72)


class ForecastPoint(BaseModel):
    device_id: int
    target_time: datetime
    predicted_kwh: float
    model_name: str = "RandomForestRegressor"


@app.get("/health")
def health_check():
    return {
        "success": True,
        "service": "bms2-ml-service",
        "models": ["IsolationForest", "RandomForestRegressor"],
        "status": "ok",
    }


@app.post("/detect-anomaly", response_model=List[AnomalyResult])
def detect_anomaly(payload: AnomalyBatchRequest):
    if not payload.readings:
        return []

    baseline = payload.baseline_kwh or [
        0.05, 0.08, 0.10, 0.11, 0.12, 0.125, 0.13, 0.14, 0.15, 0.11, 0.09, 0.06,
        0.10, 0.12, 0.125, 0.115, 0.13, 0.12, 0.11, 0.125,
    ]
    base_arr = np.array(baseline, dtype=float).reshape(-1, 1)
    incoming = np.array([[r.value_kwh] for r in payload.readings], dtype=float)
    combined = np.vstack([base_arr, incoming])

    contamination = min(0.25, max(0.05, len(incoming) / (len(combined) * 2.0)))
    detector = IsolationForest(
        n_estimators=100,
        contamination=contamination,
        random_state=42,
    )
    detector.fit(combined)

    preds = detector.predict(incoming)  # -1 = anomaly, 1 = normal
    raw_scores = -detector.score_samples(incoming)
    base_mean = float(np.mean(base_arr))
    base_std = max(float(np.std(base_arr)), 0.01)

    results: List[AnomalyResult] = []
    for reading, pred, score in zip(payload.readings, preds, raw_scores):
        z_score = abs(reading.value_kwh - base_mean) / base_std
        is_outlier = bool(pred == -1 and z_score > 3.0)
        results.append(
            AnomalyResult(
                device_id=reading.device_id,
                value_kwh=round(float(reading.value_kwh), 4),
                measured_at=reading.measured_at,
                is_anomaly=is_outlier,
                anomaly_score=round(float(score), 4),
            )
        )
    return results


def _extract_time_features(timestamps: List[datetime]) -> pd.DataFrame:
    rows = []
    for ts in timestamps:
        utc_ts = ts.astimezone(timezone.utc) if ts.tzinfo else ts.replace(tzinfo=timezone.utc)
        hour = utc_ts.hour
        weekday = utc_ts.weekday()
        rows.append(
            {
                "hour_sin": np.sin(2 * np.pi * hour / 24.0),
                "hour_cos": np.cos(2 * np.pi * hour / 24.0),
                "is_weekend": 1.0 if weekday >= 5 else 0.0,
                "is_work_hours": 1.0 if (weekday < 5 and 8 <= hour <= 18) else 0.0,
            }
        )
    return pd.DataFrame(rows)


@app.post("/forecast", response_model=List[ForecastPoint])
def forecast_demand(payload: ForecastRequest):
    now_utc = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)

    if len(payload.history) >= 8:
        hist_times = [h.measured_at for h in payload.history]
        y_train = np.array([h.value_kwh for h in payload.history], dtype=float)
    else:
        # Cold-start synthetic diurnal baseline when device has minimal history
        hist_times = [now_utc - timedelta(hours=24 - i) for i in range(24)]
        y_train = np.array(
            [0.12 if 8 <= t.hour <= 18 else 0.02 for t in hist_times],
            dtype=float,
        )

    x_train = _extract_time_features(hist_times)
    model = RandomForestRegressor(n_estimators=60, random_state=42)
    model.fit(x_train, y_train)

    future_times = [now_utc + timedelta(hours=step + 1) for step in range(payload.horizon_hours)]
    x_future = _extract_time_features(future_times)
    preds = model.predict(x_future)

    return [
        ForecastPoint(
            device_id=payload.device_id,
            target_time=target_ts,
            predicted_kwh=round(max(0.0, float(pred)), 4),
            model_name="RandomForestRegressor",
        )
        for target_ts, pred in zip(future_times, preds)
    ]
