import json
import pytest
from rwt_files import read_json, write_json
from server_policy import DISABLED_ACTIONS, seed_interaction_defaults


def test_new_world_defaults_only_disable_player_interactions(tmp_path):
    world = tmp_path / "Assets/WorldValuesFile.json"
    world.parent.mkdir()
    world.write_bytes(b'{"SeedString":"keep-seed","Features":[1,2]}')
    original=world.read_bytes()
    seed_interaction_defaults(tmp_path)
    for action in DISABLED_ACTIONS:
        assert read_json(tmp_path / f"Configs/Actions/{action}.json") == {"IsEnabled": False}
    assert world.read_bytes() == original
    assert not (tmp_path / "Configs/DifficultyConfig.json").exists()
    assert not (tmp_path / "Configs/StorytellerConfig.json").exists()


def test_defaults_keep_explicit_admin_choices_and_reject_links(tmp_path):
    path=tmp_path / "Configs/Actions/Event.json"
    path.parent.mkdir(parents=True)
    write_json(path,{"IsEnabled":True,"Cooldown":1234})
    seed_interaction_defaults(tmp_path)
    assert json.loads(path.read_text()) == {"IsEnabled":False,"Cooldown":1234}
    # A later deliberate admin change survives ordinary restarts.
    write_json(path,{"IsEnabled":True,"Cooldown":1234})
    seed_interaction_defaults(tmp_path)
    assert json.loads(path.read_text()) == {"IsEnabled":True,"Cooldown":1234}
    path.unlink()
    outside=tmp_path / "outside.json"
    outside.write_text('{}')
    path.symlink_to(outside)
    with pytest.raises(ValueError,match="Linked"):
        seed_interaction_defaults(tmp_path)
