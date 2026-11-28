import json
import asyncio
import os
from types import SimpleNamespace
import zipfile

import msgpack
import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("RIMWORLD_API_TOKEN", "temporary-internal-test-token")
import main  # noqa: E402
import player_saves as saves
from rwt_files import write_json
from save_summary import unpack_save


def setup_player(game, username="alice", value=b"one", tile=12):
    for name in ("Users", "Saves", "Settlements", "Sites", "Maps"):
        (game / "Assets" / name).mkdir(parents=True, exist_ok=True)
    write_json(game / f"Assets/Users/{username}.json", {"Username": username, "Password": "private"})
    (game / f"Assets/Saves/{username}.json").write_bytes(msgpack.packb(b"<savegame>" + value + b"</savegame>"))
    write_json(game / f"Assets/Settlements/{tile}.json", {"Username": username, "Tile": tile})
    (game / f"Assets/Maps/{tile}.json").write_bytes(b"map-" + value)


def test_six_distinct_snapshots_and_loadable_export_without_credentials(tmp_path):
    setup_player(tmp_path)
    first = saves.capture_save(tmp_path, "alice")
    assert saves.capture_save(tmp_path, "alice")["id"] == first["id"]
    for index in range(1, 9):
        (tmp_path / "Assets/Saves/alice.json").write_bytes(msgpack.packb(f"<savegame>{index}</savegame>".encode()))
        saves.capture_save(tmp_path, "alice")
    rows = saves.list_saves(tmp_path, "alice")
    assert len(rows) == 6
    assert len(list(saves.history_dir(tmp_path, "alice").glob("*.zip"))) == 6
    files = saves.read_snapshot(tmp_path, "alice", rows[0]["id"])
    assert unpack_save(files["Assets/Saves/alice.json"]) == b"<savegame>8</savegame>"
    assert not any("Users" in path for path in files)


def test_restore_only_selected_player_and_reject_tile_taken_by_other_player(tmp_path):
    setup_player(tmp_path)
    setup_player(tmp_path, "bob", b"bob", 20)
    old = saves.capture_save(tmp_path, "alice")
    setup_player(tmp_path, value=b"new")
    write_json(tmp_path / "Assets/Users/alice.json", {"Username": "alice", "Password": "changed"})
    bob = (tmp_path / "Assets/Saves/bob.json").read_bytes()
    saves.apply_player(tmp_path, "alice", "a" * 32, old["id"])
    assert b"one" in unpack_save((tmp_path / "Assets/Saves/alice.json").read_bytes())
    assert (tmp_path / "Assets/Saves/bob.json").read_bytes() == bob
    assert json.loads((tmp_path / "Assets/Users/alice.json").read_text())["Password"] == "changed"
    write_json(tmp_path / "Assets/Settlements/12.json", {"Username": "bob", "Tile": 12})
    before = (tmp_path / "Assets/Saves/alice.json").read_bytes()
    with pytest.raises(ValueError, match="another player"):
        saves.apply_player(tmp_path, "alice", "b" * 32, old["id"])
    assert (tmp_path / "Assets/Saves/alice.json").read_bytes() == before


def test_delete_removes_only_target_and_retains_recovery_copy(tmp_path):
    setup_player(tmp_path)
    setup_player(tmp_path, "bob", b"bob", 20)
    saves.apply_player(tmp_path, "alice", "c" * 32, delete=True)
    assert not (tmp_path / "Assets/Users/alice.json").exists()
    assert not (tmp_path / "Assets/Saves/alice.json").exists()
    assert not (tmp_path / "Assets/Settlements/12.json").exists()
    assert not (tmp_path / "Assets/Maps/12.json").exists()
    assert (tmp_path / "Assets/Users/bob.json").exists()
    assert not saves.history_dir(tmp_path, "alice").exists()
    assert (tmp_path / "Backups/PlayerOperations" / ("c" * 32) / "previous/Assets/Users/alice.json").exists()
    saves.apply_player(tmp_path, "alice", "c" * 32, delete=True)  # idempotent recovery


def test_snapshot_rejects_traversal_links_owner_and_tampering(tmp_path):
    setup_player(tmp_path)
    row = saves.capture_save(tmp_path, "alice")
    with pytest.raises(ValueError):
        saves.snapshot_path(tmp_path, "../alice", row["id"])
    with pytest.raises(ValueError):
        saves.snapshot_path(tmp_path, "alice", "../outside")
    path = saves.snapshot_path(tmp_path, "alice", row["id"])
    with zipfile.ZipFile(path, "a") as archive:
        archive.writestr("../../outside", b"bad")
    with pytest.raises(ValueError, match="Unsafe"):
        saves.read_snapshot(tmp_path, "alice", row["id"])


def test_failed_restore_rolls_back_every_file(tmp_path, monkeypatch):
    setup_player(tmp_path)
    old = saves.capture_save(tmp_path, "alice")
    setup_player(tmp_path, value=b"new")
    original_save = (tmp_path / "Assets/Saves/alice.json").read_bytes()
    original_map = (tmp_path / "Assets/Maps/12.json").read_bytes()
    original = saves.atomic_bytes
    failed = False
    def fail_once(path, data):
        nonlocal failed
        if path == tmp_path / "Assets/Saves/alice.json" and not failed:
            failed = True
            raise OSError("injected disk failure")
        return original(path, data)
    monkeypatch.setattr(saves, "atomic_bytes", fail_once)
    with pytest.raises(OSError):
        saves.apply_player(tmp_path, "alice", "d" * 32, old["id"])
    assert (tmp_path / "Assets/Saves/alice.json").read_bytes() == original_save
    assert (tmp_path / "Assets/Maps/12.json").read_bytes() == original_map


def test_player_save_routes_are_admin_only():
    client = TestClient(main.app)
    main.app.dependency_overrides[main.user] = lambda: "user"
    try:
        for route in ("overview", "config", "players", "player-saves?username=alice", "player-save-file?username=alice&snapshot=" + "a" * 32):
            assert client.get("/" + route).status_code == 403
        for operation in ("player-restore", "player-delete"):
            assert client.post("/" + operation, json={}).status_code == 403
    finally:
        main.app.dependency_overrides.clear()


def test_homepage_contains_only_public_settings_and_player_details(monkeypatch):
    settings = {
        "Configs/ServerConfig.json": {"Name": "Test", "IP": "private-bind", "MaxPlayers": 8, "Password": "secret"},
        "Configs/PasswordConfig.json": {"Password": "secret"},
        "Assets/WorldValuesFile.json": {"SeedString": "seed", "NPCFactions": ["internal"], "PollutedTiles": [12]},
    }
    class Result:
        def __init__(self, value):
            self.value = value
        async def fetchone(self):
            return self.value
        async def fetchall(self):
            return self.value
    class Connection:
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def execute(self, query, values=None):
            if "settings ->" in query:
                return Result({"server": settings["Configs/ServerConfig.json"], "mods": {"ModConfigs": [{"ModID": "2009463077", "ModName": "Harmony", "Settings": "private"}]}, "world_initialized": True, "boot_id": __import__("uuid").UUID("a" * 32)})
            if "count(*)" in query:
                return Result({"registered": 1})
            if "SELECT settings" in query:
                return Result({"settings": settings})
            if "SELECT username" in query:
                return Result([{"username": "alice", "colony_name": "Colony", "last_save": None}])
            return Result({"online_players": ["alice"]})
    class Pool:
        def connection(self):
            return Connection()
    monkeypatch.setattr(main, "current_state", lambda: ({"id": "a" * 32, "version": "test", "operation": {"id": "private"}}, None, "ready"))
    monkeypatch.setenv("RIMWORLD_HOST_BIND", "0.0.0.0")
    monkeypatch.setenv("RIMWORLD_HOST_PORT", "25555")
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(pool=Pool())))
    result = asyncio.run(main.homepage(request))
    serialized = json.dumps(result)
    assert "private" not in serialized and "secret" not in serialized
    assert result["settings"]["World"] == {"SeedString": "seed"}
    assert result["roster"][0]["online"]
