from pipeline import indicators
from pipeline.jobs import market


def test_short_series_clears_existing_indicators(monkeypatch):
    updates = []
    monkeypatch.setattr(market.db, "init_db", lambda: None)
    monkeypatch.setattr(market, "covered_symbols", lambda: ["TEST"])
    monkeypatch.setattr(market.psx, "fetch_eod", lambda *args, **kwargs: [])
    monkeypatch.setattr(market.db, "upsert_stocks", updates.extend)
    assert market.run_technicals()["no_history"] == 1
    row, = updates
    assert row["rsi_14"] is None and row["sma_200"] is None
    assert row["support"] is None and row["signal"] == ""
    assert "close" not in row and "current_price" not in row


def test_missing_average_and_downtrend():
    assert indicators.versus_average(100, None) == "n/a"
    assert indicators.versus_average(100, 100) == "at"
    assert indicators.derive_signal(25, "Strong downtrend") == "WATCH"
