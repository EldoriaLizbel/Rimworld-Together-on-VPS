"use client";

import { useState } from "react";
import { Download, ExternalLink, Settings2, Users } from "lucide-react";
import { usePolling } from "./GamePage";
import PlayerHistory from "./PlayerHistory";
import { groupMods } from "./mod-groups.mjs";

const date = value => value ? new Date(value).toLocaleString() : "—";
const title = value => value.replace(/^Configs\/(Actions\/)?/, "").replace(/Config\.json$/, "").replace(/\.json$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
const display = value => typeof value === "boolean" ? (value ? "Enabled" : "Disabled") : String(value ?? "—");

export default function Homepage({ c }) {
  const { data, error } = usePolling("homepage");
  const [selection, setSelection] = useState("World");
  const [filter, setFilter] = useState("");
  const [playersTab, setPlayersTab] = useState("roster");
  const [playerFilter, setPlayerFilter] = useState("all");
  const [historyPeriod, setHistoryPeriod] = useState("24h");
  if (!data) return <p role={error ? "alert" : "status"} className={error ? c.error : c.label}>{error || "Loading server information…"}</p>;
  const files = Object.keys(data.settings || {}).filter(file => Object.keys(data.settings[file]).length);
  const selected = files.includes(selection) ? selection : files[0];
  const host = data.server.host_address.includes(":") ? `[${data.server.host_address}]` : data.server.host_address;
  const { game, mods: serverMods } = groupMods(data.mods);
  const mods = serverMods.filter(mod => `${mod.ModName || mod.Name} ${mod.ModID}`.toLowerCase().includes(filter.toLowerCase()));
  const online = data.roster.filter(player => player.online).length;
  const players = data.roster.filter(player => playerFilter === "all" || (playerFilter === "online" ? player.online : !player.online));
  function navigatePlayers(event) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "roster" : event.key === "End" ? "history" : playersTab === "roster" ? "history" : "roster";
    setPlayersTab(next);
    document.getElementById(`homepage-players-${next}-tab`)?.focus();
  }
  return <div className="grid min-w-0 gap-4">
    {error && <p role="alert" className={c.error}>{error}</p>}
    <section className={`rt-panel rounded-xl ${c.card}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div><p className={`text-xs ${c.label}`}>RimWorld Together</p><h2 className="mt-1 break-words text-2xl font-semibold">{data.server.name || "Welcome to the server"}</h2>
          {data.server.description && <p className={`mt-2 max-w-prose text-sm ${c.label}`}>{data.server.description}</p>}</div>
        <span role="status" className={`rt-status ${data.status === "ready" ? "text-[color:var(--success)]" : c.label}`}>{data.status === "ready" ? "Server ready" : data.status}</span>
      </div>
      <dl className="rt-metrics text-sm">{[
        ["Server IP / port", `${host}:${data.server.host_port}`], ["Game version", data.version || "—"],
        ["Registered players", data.players], ["Player limit", data.server.max_players ?? "—"],
        ["World", data.world_initialized ? "Initialized" : "Awaiting world creation"],
        ["Last start", date(data.started_at)], ["Last heartbeat", date(data.heartbeat_at)],
      ].map(([label, value]) => <div key={label}><dt className={`text-xs ${c.label}`}>{label}</dt><dd className="mt-1 break-words font-medium tabular-nums">{value}</dd></div>)}</dl>
    </section>
    <div className="rt-panel-grid rt-homepage-panels">
      <section className={`rt-panel rt-homepage-players min-w-0 rounded-xl p-4 ${c.card}`}>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Users size={18} aria-hidden="true" /> Players <span className={`text-sm font-normal ${c.label}`}>({data.roster.length})</span></h2>
        <div role="tablist" aria-label="Player information" className="rt-config-tabs mt-3" onKeyDown={navigatePlayers}>
          {[["roster", "Players"], ["history", "Online history"]].map(([id, label]) => <button key={id} type="button" role="tab"
            id={`homepage-players-${id}-tab`} aria-controls={`homepage-players-${id}-panel`} aria-selected={playersTab === id}
            tabIndex={playersTab === id ? 0 : -1} onClick={() => setPlayersTab(id)}>{label}</button>)}
        </div>
        <div id="homepage-players-roster-panel" role="tabpanel" aria-labelledby="homepage-players-roster-tab" hidden={playersTab !== "roster"}
          tabIndex={0} className="mt-3 min-h-0 overflow-auto">
          <div className={`mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums ${c.label}`} aria-label="Player counts">
            <span>Registered <strong>{data.roster.length}</strong></span><span>Online <strong className="text-[color:var(--success)]">{online}</strong></span><span>Offline <strong>{data.roster.length - online}</strong></span>
          </div>
          <label className={`flex items-center gap-2 text-xs ${c.label}`}>Show players
            <select value={playerFilter} onChange={event => setPlayerFilter(event.target.value)} className={`min-w-0 flex-1 rounded-md px-2 ${c.input}`}>
              <option value="all">All players</option><option value="online">Online</option><option value="offline">Offline</option>
            </select>
          </label>
        {players.length ? <ul className="mt-1 divide-y divide-[color:var(--border)]" aria-label="Registered players">{players.map(player => <li key={player.username} className="flex items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0"><p className="break-all font-medium">{player.username}</p>{player.colony_name && <p className={`break-words text-xs ${c.label}`}>{player.colony_name}</p>}</div>
          <span className={`shrink-0 text-xs ${player.online ? "text-[color:var(--success)]" : c.label}`}>{player.online ? "Online" : "Offline"}</span>
        </li>)}</ul> : <p className={`mt-3 text-sm ${c.label}`}>{data.roster.length ? `No ${playerFilter} players right now.` : "No players have registered in-game yet."}</p>}
        </div>
        <div id="homepage-players-history-panel" role="tabpanel" aria-labelledby="homepage-players-history-tab" hidden={playersTab !== "history"}
          tabIndex={0} className="mt-3 min-h-0 overflow-auto">
          {playersTab === "history" && <PlayerHistory c={c} period={historyPeriod} setPeriod={setHistoryPeriod} />}
        </div>
      </section>
      <section className={`rt-panel rt-homepage-settings min-w-0 rounded-xl p-4 ${c.card}`}>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Settings2 size={18} aria-hidden="true" /> World and server settings</h2>
        {selected ? <><label className={`mt-3 block text-xs ${c.label}`} htmlFor="homepage-settings">View settings</label><select id="homepage-settings" className={`mt-1 w-full rounded-md px-2 text-sm ${c.input}`} value={selected} onChange={event => setSelection(event.target.value)}>{files.map(file => <option key={file} value={file}>{title(file)}</option>)}</select>
          <dl className="mt-3 grid min-h-0 content-start gap-3 overflow-auto text-sm">{Object.entries(data.settings[selected]).map(([key, value]) => <div key={key} className="flex items-start justify-between gap-4"><dt className={c.label}>{title(key)}</dt><dd className="max-w-[60%] break-words text-right font-medium tabular-nums">{display(value)}</dd></div>)}</dl></> : <p className={`mt-3 text-sm ${c.label}`}>Settings appear after the server starts.</p>}
      </section>
    </div>
    <section className={`rt-panel min-w-0 rounded-xl p-4 ${c.card}`} aria-labelledby="homepage-game-dlc">
      <h2 id="homepage-game-dlc" className="text-lg font-semibold">Game &amp; DLC <span className={`text-sm font-normal ${c.label}`}>({game.length})</span></h2>
      <p className={`mt-1 text-sm ${c.label}`}>Base game and expansions required by this world.</p>
      {game.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Game and DLC">{game.map(edition => <li key={edition.key}
        className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[color:var(--border)] p-3">
        <div className="min-w-0"><p className="break-words text-sm font-medium">{edition.name}</p><p className={`mt-1 text-xs ${c.label}`}>{edition.key === "Core" ? "Base game" : "DLC"}</p></div>
        <a href={`https://store.steampowered.com/app/${edition.app}/`} target="_blank" rel="noopener noreferrer" className="rt-button shrink-0 text-xs" aria-label={`View ${edition.name} on Steam`}>Steam <ExternalLink size={14} aria-hidden="true" /></a>
      </li>)}</ul> : <p role="status" className={`mt-3 text-sm ${c.label}`}>Game and DLC requirements appear after the world creator submits the modlist.</p>}
    </section>
    <section className={`rt-panel min-w-0 rounded-xl p-4 ${c.card}`}>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Server mods <span className={`text-sm font-normal ${c.label}`}>({serverMods.length})</span></h2><p className={`mt-1 text-sm ${c.label}`}>Open a mod in Steam and choose Subscribe to download and install it.</p></div>
        <label className={`grid gap-1 text-xs ${c.label}`}>Search mods<input type="search" value={filter} onChange={event => setFilter(event.target.value)} className={`w-full rounded-md px-3 text-sm sm:w-64 ${c.input}`} /></label></div>
      <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Server mods">{mods.map((mod,index) => {
        const id = String(mod.ModID || ""); const workshop = /^\d{5,20}$/.test(id); const name = mod.ModName || mod.Name || id;
        return <li key={`${id}-${index}`} className="flex min-w-0 flex-col rounded-lg border border-[color:var(--border)] p-3"><p className="break-words text-sm font-medium">{name}</p><p className={`mt-1 break-all text-xs ${c.label}`}>{id}</p><div className="mt-3 flex flex-wrap gap-3 text-xs">
          {workshop ? <><a href={`steam://url/CommunityFilePage/${id}`} className="rt-button" aria-label={`Install ${name} in Steam`}><Download size={14} aria-hidden="true" /> Install in Steam</a><a className="inline-flex items-center gap-1 underline underline-offset-4" href={`https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`} target="_blank" rel="noopener noreferrer">Workshop <ExternalLink size={14} aria-hidden="true" /></a></> : <span className={c.label}>Local mod · Workshop link unavailable</span>}
        </div></li>;
      })}</ul>
      {!mods.length && <p role="status" className={`mt-4 text-sm ${c.label}`}>{serverMods.length ? "No mods match your search." : data.mods.length ? "This world has no additional server mods." : "Waiting for the world creator to submit the server modlist."}</p>}
    </section>
  </div>;
}
