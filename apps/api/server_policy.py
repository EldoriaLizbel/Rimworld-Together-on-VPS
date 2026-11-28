"""Adopt the requested defaults once per config generation, preserving later edits."""
from rwt_files import read_json, write_json

DISABLED_ACTIONS = ("Site", "Raid", "Event")


def seed_interaction_defaults(game):
    marker = game / "Configs/.interaction-defaults-v1"
    initialized = (read_json(marker) or {}).get("version") == 1
    for action in DISABLED_ACTIONS:
        path = game / "Configs/Actions" / f"{action}.json"
        if path.is_symlink():
            raise ValueError("Linked action configuration is not permitted")
        document = read_json(path)
        if document is not None and not isinstance(document, dict):
            raise ValueError("Expected an action configuration object")
        if document is None or not initialized:
            path.parent.mkdir(parents=True, exist_ok=True)
            write_json(path, {**(document or {}), "IsEnabled": False})
    if not initialized:
        write_json(marker, {"version": 1})
