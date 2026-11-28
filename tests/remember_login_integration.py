"""Real login/session/history contracts in an isolated DB/API/web Compose project."""
import hashlib
import base64
import json
from pathlib import Path
import tempfile
import uuid

from integration import PASSWORD, cleanup, fixture, free_ports, http
import ops


def run(root, project):
    ports = free_ports(2)
    stack = fixture(root / 'source', project, ports)
    refs = {service: ops.pin(stack, service, f'rwt-ui4-{service}-candidate') for service in ('api', 'web')}
    stack.compose('up', '-d', '--wait', 'postgres', timeout=180)
    stack.schema('apply')
    for service in ('api', 'web'):
        stack.compose('up', '-d', '--no-deps', '--wait', '--wait-timeout', '90', service, refs=refs, timeout=120)
    base = f'http://127.0.0.1:{ports[1]}'
    stack.sql("""INSERT INTO player_online_sample(sampled_at,boot_id,online_players,session_counts,last_log_id)
                 VALUES(now()-interval '30 minutes','00000000-0000-0000-0000-000000000001',ARRAY['private-history-name'],'{}',0);""")
    http(base, '/api/game/homepage-history', 401)
    http(base, '/api/auth/login', 400, method='POST', payload={'username':'rimworldtogether','password':PASSWORD,'remember':'false'})
    admin = None
    for remember in (False, True):
        _, header = http(base, '/api/auth/login', 200, method='POST',
                         payload={'username':'rimworldtogether','password':PASSWORD,'remember':remember})
        cookie = header.split(';')[0]
        token = cookie.split('=', 1)[1]
        digest = hashlib.sha256(token.encode()).hexdigest()
        lower = header.lower()
        assert 'httponly' in lower and 'samesite=lax' in lower
        if remember:
            assert 'max-age=2592000' in lower
            admin = cookie
        else:
            assert 'max-age=' not in lower and 'expires=' not in lower
        expiry = int(stack.sql(f"SELECT extract(epoch FROM expires_at)::bigint FROM dashboard_sessions WHERE token_hash='{digest}';"))
        raw = token.split('.')[0]
        signed_expiry = json.loads(base64.urlsafe_b64decode(raw + '=' * (-len(raw) % 4)))['exp']
        assert expiry == signed_expiry
        seconds = int(stack.sql(f"SELECT extract(epoch FROM (expires_at-now()))::bigint FROM dashboard_sessions WHERE token_hash='{digest}';"))
        assert abs(seconds - (30*86400 if remember else 8*3600)) < 20
        http(base, '/api/auth/me', 200, cookie=cookie)
        if not remember:
            http(base, '/api/auth/logout', 200, method='POST', cookie=cookie)
            http(base, '/api/auth/me', 401, cookie=cookie)
    print('PASS real login: opt-in persistent cookie, standard session cookie, matching database/signed expiry, logout revocation', flush=True)
    http(base, '/api/users', 201, method='POST', cookie=admin,
         payload={'username':'remember-fixture','role':'user','password':PASSWORD})
    _, header = http(base, '/api/auth/login', 200, method='POST',
                     payload={'username':'remember-fixture','password':PASSWORD,'remember':True})
    player = header.split(';')[0]
    for period in ('24h','3d','7d'):
        data, _ = http(base, '/api/game/homepage-history?period='+period, 200, cookie=player)
        assert set(data) == {'start','end','samples'}
        assert data['samples'] and all(set(row)=={'sampled_at','player_count'} for row in data['samples'])
        assert 'private-history-name' not in json.dumps(data)
    http(base, '/api/game/homepage-history?period=30d', 422, cookie=player)
    http(base, '/api/game/online-history', 403, cookie=player)
    stack.compose('up','-d','--no-deps','--force-recreate','--wait','web',refs=refs,timeout=120)
    http(base, '/api/auth/me', 200, cookie=player)
    print('PASS normal player: aggregate history for 24h/3d/7d, private metrics denied, remembered session survives web replacement', flush=True)
    http(base, '/api/users/remember-fixture', 200, method='PUT', cookie=admin,
         payload={'username':'remember-fixture','role':'user','password':'changed-fixture-only'})
    http(base, '/api/auth/me', 401, cookie=player)
    http(base, '/api/auth/logout', 200, method='POST', cookie=admin)
    http(base, '/api/auth/me', 401, cookie=admin)
    print('PASS password change revokes the remembered session; all fixture sessions logged out', flush=True)


if __name__ == '__main__':
    project = 'rwt-ui4-auth-' + uuid.uuid4().hex[:8]
    with tempfile.TemporaryDirectory(prefix='rwt-ui4-auth-') as directory:
        try:
            run(Path(directory).resolve(), project)
        finally:
            cleanup([project])
