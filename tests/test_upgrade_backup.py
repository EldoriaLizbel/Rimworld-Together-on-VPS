import json
from types import SimpleNamespace

import pytest

import ops


def test_pre_upgrade_backup_records_running_binary_version_not_target_checkout():
    class Stack:
        def command(self, *args, **kwargs):
            assert '/bridge/boot.json' in args
            assert kwargs['capture']
            return SimpleNamespace(stdout=json.dumps({'version': '26.8.31.1'}).encode())
    game = {'Id': 'old-container', 'Config': {'Image': 'old-image'}}
    assert ops.GAME_VERSION == '26.10.15.1'
    assert ops.backup_game_version(Stack(), game) == '26.8.31.1'


@pytest.mark.parametrize('version', [None, '', 'unknown'])
def test_backup_waits_for_a_known_game_version(version):
    stack = SimpleNamespace(command=lambda *a, **k: SimpleNamespace(stdout=json.dumps({'version': version})))
    with pytest.raises(ValueError, match='Cannot determine'):
        ops.backup_game_version(stack, {'Id': 'game', 'Config': {'Image': 'image'}})
