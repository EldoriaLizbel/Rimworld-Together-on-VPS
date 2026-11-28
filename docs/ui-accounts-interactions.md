# Dashboard refinements and interaction defaults

## Charts and layout

The 24-hour history chart has 24 one-hour intervals (25 boundary lines). Three-day and seven-day views retain hourly resolution. Raw minute samples remain in the line; missing data is not filled with zero and uptime lines break across restarts. Individual date/time tick labels are removed, leaving one date-range caption. Native grid tooltips and an expandable hourly data table retain detailed times without crowding the chart.

Homepage player and settings cards have a fixed 23rem height. Settings and long player lists scroll internally, so switching between short and long settings does not move the mod list. Config Server places Game access password and Factory reset first, with a separate save/restart bar and keyboard-accessible category tabs. Existing drafts survive category changes and destructive actions retain typed confirmation.

## Game login to dashboard account

The supervisor already records successful native `[Log in]` events in the bridge. The API follows those records for active native players and invokes `public.provision_game_login(username, timestamp)`. Migration 009 introduces a cursor table and an explicitly granted SECURITY DEFINER function; the API does not receive direct account insertion/update privileges.

The Player accounts list refreshes automatically every five seconds while visible, pausing during edits and deletions. Newly provisioned accounts appear without a manual refresh.

An unseen successful login creates the same username with the requested initial password `password`, stored using bcrypt cost 12, and dashboard role `user`. Native game-admin status does not grant dashboard-admin status. Existing accounts, passwords and roles are never overwritten. A replayed login does not recreate a dashboard account deleted by an admin; a later genuine game login can. Login cursors remain outside the world-reset lifecycle, like dashboard accounts. Unicode letters and digits supported by native game usernames are accepted by dashboard login and account editing too.

## Disabled sites, player raids, and silver-funded events

On first adoption and after Factory Reset, the supervisor sets only Site, Raid and Event action IsEnabled fields to false, preserving the other configuration fields. `Configs/.interaction-defaults-v1` records adoption so later deliberate admin changes survive ordinary restarts. World seeds, map features, storyteller difficulty, roads and rivers are not changed by the policy.

The user explicitly requested that disabled actions apply to native game admins as well. The vendored official 26.8.31.1 source has small patches in PM_Sites, PM_Raid and PM_Events to enforce IsEnabled before the native admin cooldown bypass. This blocks silver-funded player-to-player events and player raids/sites for everyone. It does not disable RimWorld storyteller incidents.

The client uploads its event catalog before submitting the world and receiving native admin status. PM_Events therefore routes Bulk catalog uploads through the existing world-setup authorization separately from paid Send requests. Non-admin catalog changes after world creation still disconnect the caller. Native tests send actual serialized packets through these handlers, proving initial catalog acceptance, later unauthorized catalog rejection and disabled actions for standard players and game admins.

The native executable is built from pinned official release source and its original RTShared/RTNetwork assemblies; its public game version remains unchanged. Upstream source provenance, license, patch rationale and build-image digest are recorded under `apps/api/native` and Dockerfile. Existing clients and mod versions remain compatible. Full RimWorld map generation still requires a real client to validate end to end; packet-level setup, isolated server startup and schema/permission behavior are checked before rollout.
