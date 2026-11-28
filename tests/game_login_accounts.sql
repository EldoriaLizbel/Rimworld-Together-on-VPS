\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE rimworld_api;
SELECT public.provision_game_login('login-fixture', '2026-11-28T09:00:00Z');
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.user_profile WHERE username='login-fixture'
   AND role='user' AND password <> 'password' AND public.crypt('password',password)=password) THEN
   RAISE EXCEPTION 'Game login did not create a normal account with a hashed initial password';
 END IF;
END $$;

UPDATE public.user_profile SET password=public.crypt('changed',public.gen_salt('bf',4)), role='superuser' WHERE username='login-fixture';
SET LOCAL ROLE rimworld_api;
SELECT public.provision_game_login('login-fixture','2026-11-28T09:01:00Z');
DO $$ BEGIN
 BEGIN
  INSERT INTO public.user_profile(username,role) VALUES('privilege-bypass','superuser');
  RAISE EXCEPTION 'API unexpectedly has direct account insertion permission';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.user_profile WHERE username='login-fixture'
   AND role='superuser' AND public.crypt('changed',password)=password) THEN
   RAISE EXCEPTION 'A later game login overwrote an existing password or role';
 END IF;
END $$;

DELETE FROM public.user_profile WHERE username='login-fixture';
SET LOCAL ROLE rimworld_api;
SELECT public.provision_game_login('login-fixture','2026-11-28T09:01:00Z');
RESET ROLE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.user_profile WHERE username='login-fixture') THEN
   RAISE EXCEPTION 'Polling replay recreated a deleted account';
 END IF;
END $$;
SET LOCAL ROLE rimworld_api;
SELECT public.provision_game_login('login-fixture','2026-11-28T09:02:00Z');
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.user_profile WHERE username='login-fixture' AND role='user') THEN
   RAISE EXCEPTION 'A new game login did not recreate the deleted account';
 END IF;
END $$;
ROLLBACK;
\echo 'PASS account provisioning: bcrypt password, normal role, preserved credentials/roles, no direct API INSERT, replay safe, next-login creation.'
