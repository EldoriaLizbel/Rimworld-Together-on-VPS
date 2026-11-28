"""Focused acceptance in a disposable Docker project; never reads production state."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import uuid

from integration import PASSWORD, cleanup, fixture, free_ports, http
import ops

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
import supervisor  # noqa: E402


def until(check, message):
    deadline = time.monotonic() + 100
    while time.monotonic() < deadline:
        if check():
            return
        time.sleep(1)
    raise AssertionError(message)


def run(root, project):
    ports = free_ports(2)
    stack = fixture(root / "source", project, ports)
    refs = {service: ops.pin(stack, service, "rwt-ui2-" + ("native" if service == "rimworld" else service) + "-candidate")
            for service in ops.SERVICES}
    version = len(ops.db.migrations())
    ops.apply_release(stack, argparse.Namespace(scope="all", maintenance=False, dry_run=False),
                      target={"commit": "a" * 40, "schema": [version, version], "images": refs})
    base = f"http://127.0.0.1:{ports[1]}"
    bridge = Path(subprocess.check_output(["docker", "volume", "inspect", project + "_game_bridge", "--format", "{{.Mountpoint}}"], text=True).strip())
    boot = json.loads((bridge / "boot.json").read_text())
    assert boot["version"] == ops.GAME_VERSION
    assert not boot["world_initialized"]
    for action in ("Site", "Raid", "Event"):
        assert not json.loads((stack.game / f"Configs/Actions/{action}.json").read_text())["IsEnabled"]
    supervisor.LOGINS = bridge / "logins"
    supervisor.SPOOL = bridge / "logs"
    logger = supervisor.GameLog(boot)
    username = "automatic-login-fixture"
    native_user = stack.game / f"Assets/Users/{username}.json"
    native_user.write_text(json.dumps({"Username": username, "IsAdmin": True}))
    native_user.chmod(0o644)

    def login_event():
        logger.record(f"[12:00:00] | [Log in] > {username} | 127.0.0.1")
        login_file = logger.login_directory / (hashlib.sha256(username.encode()).hexdigest() + ".json")
        assert json.loads(login_file.read_text())["username"] == username

    login_event()
    until(lambda: stack.sql(f"SELECT count(*) FROM user_profile WHERE username='{username}';") == "1", "Native login was not provisioned")
    _, user_cookie = http(base, "/api/auth/login", 200, method="POST", payload={"username": username, "password": "password"})
    user_cookie = user_cookie.split(";")[0]
    result, _ = http(base, "/api/auth/me", 200, cookie=user_cookie)
    assert result["user"]["role"] == "user"
    http(base, "/api/game/homepage", 200, cookie=user_cookie)
    http(base, "/api/game/config", 403, cookie=user_cookie)
    print("PASS native login record → API synchronization → bcrypt dashboard sign-in with normal role", flush=True)

    _, admin_cookie = http(base, "/api/auth/login", 200, method="POST", payload={"username": "rimworldtogether", "password": PASSWORD})
    admin_cookie = admin_cookie.split(";")[0]
    http(base, f"/api/users/{username}", 200, method="DELETE", cookie=admin_cookie)
    time.sleep(5)
    assert stack.sql(f"SELECT count(*) FROM user_profile WHERE username='{username}';") == "0"
    http(base, "/api/auth/me", 401, cookie=user_cookie)
    login_event()
    until(lambda: stack.sql(f"SELECT count(*) FROM user_profile WHERE username='{username}';") == "1", "Next login did not recreate account")
    http(base, f"/api/users/{username}", 200, method="PUT", cookie=admin_cookie,
         payload={"username": username, "password": "custom-password", "role": "user", "nickname": "Fixture"})
    login_event()
    time.sleep(5)
    http(base, "/api/auth/login", 200, method="POST", payload={"username": username, "password": "custom-password"})
    http(base, "/api/auth/login", 401, method="POST", payload={"username": username, "password": "password"})
    print("PASS deletion is not undone by polling; next login provisions; changed credentials survive later logins", flush=True)

    reset, _ = http(base, "/api/game/factory-reset", 202, method="POST", cookie=admin_cookie,
                    payload={"confirm": "factory-reset", "erase_world": "RESET WORLD"})
    def reset_ready():
        result, _ = http(base, "/api/game/overview", 200, cookie=admin_cookie)
        operation = result.get("operation") or {}
        return operation.get("id") == reset["operation"]["id"] and operation.get("status") == "applied" and result["status"] == "ready"
    until(reset_ready, "Isolated factory reset did not finish")
    for action in ("Site", "Raid", "Event"):
        assert not json.loads((stack.game / f"Configs/Actions/{action}.json").read_text())["IsEnabled"]
    assert stack.sql("SELECT count(*) FROM player_data;") == "0"
    assert stack.sql(f"SELECT count(*) FROM user_profile WHERE username='{username}';") == "1"
    print("PASS isolated factory reset re-applies disabled defaults and preserves dashboard accounts", flush=True)


if __name__ == "__main__":
    project = "rwt-ui2-acceptance-" + uuid.uuid4().hex[:8]
    with tempfile.TemporaryDirectory(prefix="rwt-ui2-acceptance-") as directory:
        try:
            run(Path(directory).resolve(), project)
        finally:
            cleanup([project])
