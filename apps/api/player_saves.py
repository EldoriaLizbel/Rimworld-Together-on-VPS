"""Six native save revisions per player. Only the stopped supervisor restores files."""
import hashlib
import json
import os
import re
import shutil
import tempfile
import uuid
import zipfile
from pathlib import Path

from rwt_files import GAME_USERNAME, IDENTIFIER, now, open_game_file, read_json, write_json

KEEP = 6
MAX_FILE = 48 * 1024 * 1024
MAX_TOTAL = 256 * 1024 * 1024
TILE = re.compile(r"-?\d+\.json")


def player_file(game, username):
    if not GAME_USERNAME.fullmatch(username):
        raise ValueError("Invalid player name")
    path = Path(game) / "Assets/Users" / f"{username}.json"
    if (read_json(path) or {}).get("Username") != username:
        raise ValueError("Game player not found")
    return path


def history_dir(game, username):
    if not GAME_USERNAME.fullmatch(username):
        raise ValueError("Invalid player name")
    return Path(game) / "Backups/PlayerHistory" / hashlib.sha256(username.encode()).hexdigest()


def bounded_read(path):
    with open_game_file(path) as source:
        before = os.fstat(source.fileno())
        data = source.read(MAX_FILE + 1)
        after = os.fstat(source.fileno())
    current = path.stat()
    def signature(value):
        return (value.st_ino, value.st_size, value.st_mtime_ns)
    if len(data) > MAX_FILE or not data or signature(before) != signature(after) or signature(after) != signature(current):
        raise ValueError("Save is too large, empty or still being written")
    return data


def owned_files(game, username):
    paths = []
    for group in ("Settlements", "Sites"):
        for path in sorted((Path(game) / f"Assets/{group}").glob("*.json")):
            if not TILE.fullmatch(path.name):
                continue
            if (read_json(path) or {}).get("Username") == username:
                paths.append(path)
                if group == "Settlements":
                    map_path = Path(game) / "Assets/Maps" / path.name
                    if map_path.exists():
                        paths.append(map_path)
    return paths


def snapshot_path(game, username, snapshot):
    if not IDENTIFIER.fullmatch(snapshot):
        raise ValueError("Invalid save identifier")
    path = history_dir(game, username) / f"{snapshot}.zip"
    if path.resolve() != path.absolute():
        raise ValueError("Linked save history is not permitted")
    return path


def list_saves(game, username):
    rows = []
    for path in history_dir(game, username).glob("*.zip"):
        if not IDENTIFIER.fullmatch(path.stem):
            continue
        with open_game_file(path) as source, zipfile.ZipFile(source) as archive:
            info = archive.getinfo("snapshot.json")
            if info.file_size > 65536:
                raise ValueError("Invalid save metadata")
            metadata = json.loads(archive.read(info))
            if metadata.get("username") != username or metadata.get("id") != path.stem:
                raise ValueError("Save history owner mismatch")
            rows.append(metadata)
    return sorted(rows, key=lambda row: (row["created_at"], row["id"]), reverse=True)[:KEEP]


def capture_save(game, username):
    game = Path(game)
    player_file(game, username)
    save = game / "Assets/Saves" / f"{username}.json"
    if not save.exists():
        return None
    paths = [save, *owned_files(game, username)]
    files = {}
    total = 0
    for path in paths:
        payload = bounded_read(path)
        total += len(payload)
        if total > MAX_TOTAL:
            raise ValueError("Player snapshot exceeds the size limit")
        files[path.relative_to(game).as_posix()] = payload
    # A second save during the metadata reads must be picked up on the next pass.
    if hashlib.sha256(bounded_read(save)).digest() != hashlib.sha256(files[save.relative_to(game).as_posix()]).digest():
        raise ValueError("Save changed during snapshot")
    signature = hashlib.sha256()
    for name, payload in sorted(files.items()):
        signature.update(name.encode() + b"\0" + hashlib.sha256(payload).digest())
    digest = signature.hexdigest()
    existing = list_saves(game, username)
    if existing and existing[0]["state_sha256"] == digest:
        return existing[0]
    identity = uuid.uuid4().hex
    stamp = now().isoformat()
    metadata = {"id": identity, "username": username, "created_at": stamp,
                "source_modified_at": save.stat().st_mtime,
                "state_sha256": digest, "bytes": total, "files": sorted(files)}
    folder = history_dir(game, username)
    if folder.resolve() != folder.absolute():
        raise ValueError("Linked history directory is not permitted")
    folder.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=".pending-", dir=folder)
    try:
        with os.fdopen(fd, "w+b") as target:
            with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("snapshot.json", json.dumps(metadata))
                for relative, payload in files.items():
                    archive.writestr(relative, payload)
            target.flush()
            os.fsync(target.fileno())
        os.chmod(name, 0o644)
        os.replace(name, folder / f"{identity}.zip")
    finally:
        Path(name).unlink(missing_ok=True)
    keep = {item["id"] for item in list_saves(game, username)}
    for path in folder.glob("*.zip"):
        if IDENTIFIER.fullmatch(path.stem) and path.stem not in keep:
            path.unlink()
    return metadata


def read_snapshot(game, username, snapshot):
    path = snapshot_path(game, username, snapshot)
    files = {}
    total = 0
    allowed_save = f"Assets/Saves/{username}.json"
    with open_game_file(path) as source, zipfile.ZipFile(source) as archive:
        if len(archive.infolist()) > 4096:
            raise ValueError("Too many snapshot files")
        metadata = None
        for info in archive.infolist():
            total += info.file_size
            parts = info.filename.split("/")
            allowed = info.filename == allowed_save or (
                len(parts) == 3 and parts[0] == "Assets" and parts[1] in ("Settlements", "Sites", "Maps")
                and TILE.fullmatch(parts[2]))
            if info.filename == "snapshot.json":
                if metadata is not None or info.file_size > 65536:
                    raise ValueError("Invalid snapshot metadata")
                metadata = json.loads(archive.read(info))
                continue
            if not allowed or info.filename in files or info.file_size > MAX_FILE or total > MAX_TOTAL:
                raise ValueError("Unsafe snapshot contents")
            files[info.filename] = archive.read(info)
    if not metadata or metadata.get("username") != username or metadata.get("id") != snapshot or allowed_save not in files:
        raise ValueError("Snapshot owner or save does not match")
    digest = hashlib.sha256()
    for name, data in sorted(files.items()):
        digest.update(name.encode() + b"\0" + hashlib.sha256(data).digest())
        if "/Settlements/" in name or "/Sites/" in name:
            document = json.loads(data)
            if document.get("Username") != username or str(document.get("Tile")) + ".json" != Path(name).name:
                raise ValueError("Snapshot ownership mismatch")
    if digest.hexdigest() != metadata.get("state_sha256"):
        raise ValueError("Snapshot checksum mismatch")
    settlement_names = {Path(name).name for name in files if "/Settlements/" in name}
    if any(Path(name).name not in settlement_names for name in files if "/Maps/" in name):
        raise ValueError("Snapshot map has no owned settlement")
    return files


def atomic_bytes(path, payload):
    if path.resolve() != path.absolute():
        raise ValueError("Linked game files are not permitted")
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=".pending-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as target:
            target.write(payload)
            target.flush()
            os.fsync(target.fileno())
        os.chmod(name, 0o644)
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


def apply_player(game, username, operation, snapshot=None, delete=False):
    """Called only after RTServer has exited; journal supports crash recovery."""
    game = Path(game)
    if not IDENTIFIER.fullmatch(operation):
        raise ValueError("Invalid operation")
    transaction = game / "Backups/PlayerOperations" / operation
    if transaction.resolve() != transaction.absolute():
        raise ValueError("Linked operation directory is not permitted")
    transaction.mkdir(parents=True, exist_ok=True, mode=0o700)
    transaction.chmod(0o700)
    journal = transaction / "operation.json"
    progress = read_json(journal) or {}
    if progress.get("status") == "complete":
        return
    if progress.get("status") == "applying":
        for name in progress["targets"]:
            previous = transaction / "previous" / name
            if previous.exists():
                atomic_bytes(game / name, bounded_read(previous))
            else:
                (game / name).unlink(missing_ok=True)
        if (transaction / "history").exists() and not history_dir(game, username).exists():
            os.replace(transaction / "history", history_dir(game, username))
        write_json(journal, {"status": "recovered"}, mode=0o600)
    user = player_file(game, username)
    desired = {} if delete else read_snapshot(game, username, snapshot)
    # Snapshot conflicts must be checked before touching any active file.
    for name in desired:
        if "/Settlements/" in name or "/Sites/" in name or "/Maps/" in name:
            tile = Path(name).name
            for group in ("Settlements", "Sites"):
                owner = read_json(game / f"Assets/{group}/{tile}")
                if owner and owner.get("Username") != username:
                    raise ValueError("A saved tile now belongs to another player")
    capture_save(game, username)
    current = [game / "Assets/Saves" / f"{username}.json", *owned_files(game, username)]
    if delete:
        current.append(user)
    targets = sorted({path.relative_to(game).as_posix() for path in current} | set(desired))
    for name in targets:
        source = game / name
        if source.exists():
            atomic_bytes(transaction / "previous" / name, bounded_read(source))
    write_json(journal, {"status": "applying", "username": username, "targets": targets}, mode=0o600)
    try:
        for name in targets:
            if name in desired:
                atomic_bytes(game / name, desired[name])
            else:
                (game / name).unlink(missing_ok=True)
        if delete:
            folder = history_dir(game, username)
            if folder.exists():
                if folder.resolve() != folder.absolute():
                    raise ValueError("Linked save history")
                os.replace(folder, transaction / "history")
        write_json(journal, {"status": "complete", "username": username}, mode=0o600)
    except BaseException:
        for name in targets:
            previous = transaction / "previous" / name
            if previous.exists():
                atomic_bytes(game / name, bounded_read(previous))
            else:
                (game / name).unlink(missing_ok=True)
        if delete and (transaction / "history").exists():
            shutil.move(transaction / "history", history_dir(game, username))
        write_json(journal, {"status": "rolled-back"}, mode=0o600)
        raise
