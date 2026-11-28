# Homepage and per-player save history

The default page is Homepage. Signed-in standard users see only this navigation item. All management routes, including the previous Server Overview, require `superuser` in both Next.js and FastAPI. Homepage returns an explicit public settings projection; password files, bans, private bind addresses, management requests and dashboard accounts are excluded.

Homepage shows the published IP/port, Together game-server version, registered-player count, roster with sampled online status, start/heartbeat times, read-only world/server settings, and the recorded mod list. Numeric Workshop IDs link to the official Workshop and to the Steam client. Users choose Subscribe in Steam to install. Core and DLC link to their Steam store pages. A reset world has no recorded mods until the world creator submits them.

## Save history

The supervisor watches stable `Assets/Saves/<username>.json` files, waiting for unchanged file metadata across two passes, approximately four seconds after upload. Each different captured state includes the native save and that player's settlements, sites and settlement maps. Native saves are binary MessagePack/LZ4 despite their `.json` filename. Download `.rws` decodes the native envelope into RimWorld XML; place it in the local RimWorld Saves folder and enable the matching game version, DLC and mods. A native ZIP preserves server-side files. Neither download contains game passwords or dashboard credentials.

The latest six captured states are kept under `Backups/PlayerHistory/<SHA256(username)>/<snapshot-id>.zip`. Capture begins when this feature is installed; it cannot recreate saves already overwritten by the old server. Two uploads between capture passes can produce only the most recent observable revision.

Restore and deletion require an Administrator and explicit UI confirmation. The supervisor stops the official server before changing files and restarts it afterward; all connected clients must reconnect. Restore changes only the selected player's save, settlements, sites and maps, preserving their current login. A tile now owned by another player rejects the restore. Reset data uses the official `resetplayer` command and retains the login.

The existing native `UseClientSave` policy is preserved (currently true). On reconnect, the player must select the restored server copy if offered a choice, or use the downloaded `.rws` locally. Loading an older client copy can replace the restored server progress. The dashboard explains this next to save history.

Deletion removes the selected game login and its active gameplay files. The database mirror reconciles deletions, including an empty roster, and the page removes confirmed deletions without a manual refresh. Dashboard-account deletion is separate and revokes sessions through existing foreign-key cleanup.

Before restore/delete, a recovery journal and originals are written beneath `Backups/PlayerOperations/<operation-id>` (mode 0700). Interrupted transactions recover before the game starts. Recovery journals and deleted-player archives are administrative recovery data and are not counted as the six downloadable revisions; they are retained until an operator removes them or resets the world.

## Factory-reset audit

Factory reset archives `Assets`, `Configs`, `Logs`, and `Backups` beneath `.factory-resets/<reset-id>`. This also archives player save history and recovery journals. The next successful synchronization atomically clears `player_data`, `player_online_sample`, `worker_sample`, `server_log`, and `world_config`, replacing the world snapshot. New health/history rows may then appear immediately. Dashboard users, dashboard sessions, login budgets and schema-migration records are outside the world lifecycle and remain intact. Old `.factory-resets` archives and deployment backups are retained deliberately for recovery; a factory reset is not a secure erase of backups.

Validation uses isolated fixtures for retention, decoded exports, ownership/collision checks, deletion, interrupted writes, public-response filtering, role enforcement and factory resets. No production factory reset or real player's restore/delete is performed as a test.
