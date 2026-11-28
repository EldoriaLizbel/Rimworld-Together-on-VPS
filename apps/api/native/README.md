# Native event-catalog compatibility patch

Source and RTShared/RTNetwork assemblies are from the official RimWorld Together release `26.10.15.1`, commit `d301605c61b96343a4f610e836db8367fd99c9a9`:
https://github.com/RimWorld-Together/Rimworld-Together/tree/26.10.15.1

Only `Source/Server/PacketManagers/PM_Events.cs`, `PM_Raid.cs` and `PM_Sites.cs` differ. The world creator uploads the event catalog before `PM_World.ReceiveWorld` grants native admin status. Upstream checks the Event action toggle before distinguishing catalog uploads from silver-funded sends; disabling that action therefore also rejects initial setup data.

The patch routes Bulk catalog uploads through the existing `SetEvents` authorization check before checking the paid-event action toggle. Non-admin catalog changes after world creation remain forbidden. Event, Raid and Site packet handlers explicitly require IsEnabled before the native cooldown checks, so a disabled action applies to game admins too, as requested. This covers silver-funded player events and player raids/sites. Storyteller incidents, console maintenance commands and world generation are unchanged.

The Docker build uses .NET 8 self-contained single-file publication and ReadyToRun, after running the native policy tests. Composite ReadyToRun is disabled to avoid recompiling the complete framework on this VPS. The runtime remains the pinned official image. Keep the upstream license alongside this source.
