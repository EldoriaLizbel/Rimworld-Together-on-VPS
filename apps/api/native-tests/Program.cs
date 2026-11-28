using System.Reflection;
using System.Runtime.CompilerServices;
using RTNetwork.Components;
using RTNetwork.PacketManagers;
using RTNetwork.Packets;
using RTServer.Core;
using RTServer.Files;
using RTServer.Hooks.Shared;
using RTServer.PacketManagers;
using RTShared.Files;
using RTShared.Files.Actions;
using RTShared.Files.Configs;
using RTShared.Files.Player;
using RTShared.Misc;
using static RTNetwork.Packets.PKT_Event;

void Check(bool value, string message) { if (!value) throw new Exception(message); }
bool Disconnected(Listener listener) => (bool)typeof(Listener).GetProperty("IsDisconnecting", BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance).GetValue(listener);
int Queued(Listener listener)
{
    var queue = typeof(Listener).GetProperty("PacketQueue", BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance).GetValue(listener);
    return (int)queue.GetType().GetProperty("Count").GetValue(queue);
}
ServerClient Client()
{
    var client = new ServerClient(null, null, false);
    client.GetData<FL_Player>(new FL_Player { Username = "policy-test", IsAdmin = false });
    var listener = (Listener)RuntimeHelpers.GetUninitializedObject(typeof(Listener));
    var queue = typeof(Listener).GetProperty("PacketQueue", BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance);
    queue.SetValue(listener, Activator.CreateInstance(queue.PropertyType));
    typeof(ServerClient).GetProperty("Listener").SetValue(client, listener);
    return client;
}

var folder = Path.Combine(Path.GetTempPath(), "rwt-native-policy-" + Guid.NewGuid());
Directory.CreateDirectory(folder);
Master.ServerConfig = new FL_ServerConfig();
Master.EventsPath = Path.Combine(folder, "Events");
Master.SystemLogsPath = Path.Combine(folder, "Logs");
Directory.CreateDirectory(Master.EventsPath);
Directory.CreateDirectory(Master.SystemLogsPath);
ServerPrinter.CreateLogger();
FL_PlanetConfig.SavePath = Path.Combine(folder, "WorldValuesFile.json");
Master.ActionConfigs = new FL_ActionsConfig {
    EventAction = new ACT_Event { IsEnabled = false },
    SiteAction = new ACT_Site { IsEnabled = false },
    RaidAction = new ACT_Raid { IsEnabled = false }
};

var client = Client();
var events = new PKT_Event { CurrentStepMode = StepMode.Bulk };
events.Files.Add(new FL_Event { Name = "Bootstrap event", DefName = "Bootstrap", IsEnabled = true });
new PM_Events().Receive(client, Serializer.ConvertObjectToBytes(events), PacketHeader.Event);
var catalog = Path.Combine(Master.EventsPath, "Bootstrap.json");
Check(File.Exists(catalog), "Disabled paid events blocked the initial world catalog");
Check(PM_Events.LoadedEvents.Count == 1, "Initial event catalog not loaded");
var original = File.ReadAllText(catalog);

File.WriteAllText(FL_PlanetConfig.SavePath, "{}");
client = Client();
events.Files[0].Name = "Unauthorized replacement";
new PM_Events().Receive(client, Serializer.ConvertObjectToBytes(events), PacketHeader.Event);
Check(File.ReadAllText(catalog) == original, "Non-admin replaced an initialized world's event catalog");
Check(Disconnected(client.Listener), "Unauthorized catalog update was not disconnected");

client = Client();
var send = new PKT_Event { CurrentStepMode = StepMode.Send, ToTile = 12 };
new PM_Events().Receive(client, Serializer.ConvertObjectToBytes(send), PacketHeader.Event);
Check(!Disconnected(client.Listener), "Disabled paid-event request should be recovered, not disconnect the player");
Check(!FL_PlayerCooldown.CheckIfCanEvent(client.GetData<FL_Player>(), new ACT_Event { IsEnabled = false }), "Paid event bypassed disabled setting");
Check(!FL_PlayerCooldown.CheckIfCanRaid(client.GetData<FL_Player>(), new ACT_Raid { IsEnabled = false }), "Raid bypassed disabled setting");
Check(!FL_PlayerCooldown.CheckIfCanSite(client.GetData<FL_Player>(), new ACT_Site { IsEnabled = false }), "Site bypassed disabled setting");
Check(File.ReadAllText(catalog) == original, "Paid event unexpectedly changed setup data");

client = Client();
client.GetData<FL_Player>().IsAdmin = true;
new PM_Events().Receive(client, Serializer.ConvertObjectToBytes(send), PacketHeader.Event);
Check(Queued(client.Listener) == 1, "Admin's disabled silver-funded event was not recovered");
new PM_Raid().Receive(client, null, PacketHeader.Raid);
Check(Queued(client.Listener) == 2, "Admin bypassed disabled player raids");
new PM_Sites().Receive(client, null, PacketHeader.Site);
Check(Queued(client.Listener) == 3, "Admin bypassed disabled sites");
Console.WriteLine("PASS native: initial world catalog accepted, later unauthorized catalog rejected, silver-funded events/raids/sites disabled including game admins.");
Directory.Delete(folder, true);
