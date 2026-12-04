from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert "IsolationForest" in body["models"]
    assert "RandomForestRegressor" in body["models"]


def test_detect_anomaly_flags_extreme_spike():
    res = client.post(
        "/detect-anomaly",
        json={
            "baseline_kwh": [0.10, 0.11, 0.12, 0.125, 0.12, 0.13, 0.11, 0.12, 0.125, 0.115],
            "readings": [
                {"device_id": 1, "value_kwh": 0.12, "measured_at": "2026-12-04T07:00:00Z"},
                {"device_id": 1, "value_kwh": 4.85, "measured_at": "2026-12-04T07:05:00Z"},
            ],
        },
    )
    assert res.status_code == 200
    results = res.json()
    assert len(results) == 2
    assert results[0]["is_anomaly"] is False
    assert results[1]["is_anomaly"] is True


def test_forecast_returns_24_hourly_predictions():
    base = datetime(2026, 12, 3, 0, 0, tzinfo=timezone.utc)
    history = [
        {
            "measured_at": (base + timedelta(hours=h)).isoformat(),
            "value_kwh": 0.125 if 8 <= h <= 18 else 0.015,
        }
        for h in range(24)
    ]
    res = client.post(
        "/forecast",
        json={"device_id": 1, "history": history, "horizon_hours": 24},
    )
    assert res.status_code == 200
    points = res.json()
    assert len(points) == 24
    assert all(p["model_name"] == "RandomForestRegressor" for p in points)
    assert all(p["predicted_kwh"] >= 0 for p in points)
