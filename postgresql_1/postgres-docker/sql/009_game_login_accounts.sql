BEGIN;

-- Kept outside the world lifecycle so deleting a dashboard account does not
-- recreate it on every polling pass. A subsequent successful game login may.
CREATE TABLE IF NOT EXISTS public.game_dashboard_login (
    username text PRIMARY KEY,
    last_game_login timestamptz NOT NULL
);

CREATE OR REPLACE FUNCTION public.provision_game_login(p_username text, p_login timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF p_username IS NULL OR char_length(p_username) NOT BETWEEN 1 AND 64
       OR p_username ~ '[[:space:][:cntrl:]]' OR position('/' in p_username) > 0
       OR position(E'\\' in p_username) > 0 OR p_login IS NULL THEN
        RAISE EXCEPTION 'Invalid game login';
    END IF;
    INSERT INTO public.game_dashboard_login(username, last_game_login)
    VALUES (p_username, p_login)
    ON CONFLICT (username) DO UPDATE SET last_game_login = EXCLUDED.last_game_login
      WHERE public.game_dashboard_login.last_game_login < EXCLUDED.last_game_login;
    IF NOT FOUND THEN RETURN false; END IF;

    INSERT INTO public.user_profile(username, password, role)
    SELECT p_username, public.crypt('password', public.gen_salt('bf', 12)), 'user'
    WHERE NOT EXISTS (SELECT 1 FROM public.user_profile WHERE username = p_username)
    ON CONFLICT (username) DO NOTHING;
    RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.provision_game_login(text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.provision_game_login(text, timestamptz) TO rimworld_api;
GRANT SELECT ON public.game_dashboard_login TO rimworld_api;

COMMIT;
