from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace
import os

from fastapi.testclient import TestClient

os.environ.setdefault("RIMWORLD_API_TOKEN", "temporary-internal-test-token")
import main  # noqa: E402


def test_homepage_history_requires_login_and_exposes_only_bounded_aggregate_counts(monkeypatch):
    calls = []
    stamp = datetime.now(timezone.utc)

    class Connection:
        async def execute(self, sql, args):
            calls.append((sql, args))
            return self

        async def fetchall(self):
            return [{"sampled_at": stamp, "player_count": 2}]

    @asynccontextmanager
    async def connection():
        yield Connection()

    monkeypatch.setattr(main.app.state, "pool", SimpleNamespace(connection=connection), raising=False)
    client = TestClient(main.app)
    assert client.get('/homepage-history').status_code == 401
    main.app.dependency_overrides[main.user] = lambda: 'ordinary-player'
    try:
        for period, hours in [('24h', 24), ('3d', 72), ('7d', 168)]:
            response = client.get('/homepage-history', params={'period': period})
            assert response.status_code == 200
            data = response.json()
            assert set(data) == {'start', 'end', 'samples'}
            assert set(data['samples'][0]) == {'sampled_at', 'player_count'}
            assert (calls[-1][1][1] - calls[-1][1][0]).total_seconds() == hours * 3600
        assert client.get('/homepage-history?period=30d').status_code == 422
        assert client.get('/online-history').status_code == 403
        assert len(calls) == 3
    finally:
        main.app.dependency_overrides.clear()
