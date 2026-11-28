"use client";

import { useState } from "react";
import { Download, ExternalLink, Settings2, Users } from "lucide-react";
import { usePolling } from "./GamePage";

const date = value => value ? new Date(value).toLocaleString() : "—";
const title = value => value.replace(/^Configs\/(Actions\/)?/, "").replace(/Config\.json$/, "").replace(/\.json$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
const display = value => typeof value === "boolean" ? (value ? "Enabled" : "Disabled") : String(value ?? "—");
const stores = {Core:294100, Royalty:1149640, Ideology:1392840, Biotech:1826140, Anomaly:2380740, Odyssey:3022790};

export default function Homepage({ c }) {
  const { data, error } = usePolling("homepage");
  const [selection, setSelection] = useState("World");
  const [filter, setFilter] = useState("");
  if (!data) return <p role={error ? "alert" : "status"} className={error ? c.error : c.label}>{error || "Loading server information…"}</p>;
  const files = Object.keys(data.settings || {}).filter(file => Object.keys(data.settings[file]).length);
  const selected = files.includes(selection) ? selection : files[0];
  const host = data.server.host_address.includes(":") ? `[${data.server.host_address}]` : data.server.host_address;
  const mods = (data.mods || []).filter(mod => `${mod.ModName || mod.Name} ${mod.ModID}`.toLowerCase().includes(filter.toLowerCase()));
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
        {data.roster.length ? <ul className="mt-3 min-h-0 divide-y divide-[color:var(--border)] overflow-auto" aria-label="Registered players">{data.roster.map(player => <li key={player.username} className="flex items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0"><p className="break-all font-medium">{player.username}</p>{player.colony_name && <p className={`break-words text-xs ${c.label}`}>{player.colony_name}</p>}</div>
          <span className={`shrink-0 text-xs ${player.online ? "text-[color:var(--success)]" : c.label}`}>{player.online ? "Online" : "Offline"}</span>
        </li>)}</ul> : <p className={`mt-3 text-sm ${c.label}`}>No players have registered in-game yet.</p>}
      </section>
      <section className={`rt-panel rt-homepage-settings min-w-0 rounded-xl p-4 ${c.card}`}>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Settings2 size={18} aria-hidden="true" /> World and server settings</h2>
        {selected ? <><label className={`mt-3 block text-xs ${c.label}`} htmlFor="homepage-settings">View settings</label><select id="homepage-settings" className={`mt-1 w-full rounded-md px-2 text-sm ${c.input}`} value={selected} onChange={event => setSelection(event.target.value)}>{files.map(file => <option key={file} value={file}>{title(file)}</option>)}</select>
          <dl className="mt-3 grid min-h-0 content-start gap-3 overflow-auto text-sm">{Object.entries(data.settings[selected]).map(([key, value]) => <div key={key} className="flex items-start justify-between gap-4"><dt className={c.label}>{title(key)}</dt><dd className="max-w-[60%] break-words text-right font-medium tabular-nums">{display(value)}</dd></div>)}</dl></> : <p className={`mt-3 text-sm ${c.label}`}>Settings appear after the server starts.</p>}
      </section>
    </div>
    <section className={`rt-panel min-w-0 rounded-xl p-4 ${c.card}`}>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Server mods <span className={`text-sm font-normal ${c.label}`}>({data.mods.length})</span></h2><p className={`mt-1 text-sm ${c.label}`}>Open a mod in Steam and choose Subscribe to download and install it.</p></div>
        <label className={`grid gap-1 text-xs ${c.label}`}>Search mods<input type="search" value={filter} onChange={event => setFilter(event.target.value)} className={`w-full rounded-md px-3 text-sm sm:w-64 ${c.input}`} /></label></div>
      <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Server mods">{mods.map((mod,index) => {
        const id = String(mod.ModID || ""); const workshop = /^\d{5,20}$/.test(id); const store = stores[id]; const name = mod.ModName || mod.Name || id;
        return <li key={`${id}-${index}`} className="flex min-w-0 flex-col rounded-lg border border-[color:var(--border)] p-3"><p className="break-words text-sm font-medium">{name}</p><p className={`mt-1 break-all text-xs ${c.label}`}>{id}</p><div className="mt-3 flex flex-wrap gap-3 text-xs">
          {workshop ? <><a href={`steam://url/CommunityFilePage/${id}`} className="rt-button" aria-label={`Install ${name} in Steam`}><Download size={14} aria-hidden="true" /> Install in Steam</a><a className="inline-flex items-center gap-1 underline underline-offset-4" href={`https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`} target="_blank" rel="noopener noreferrer">Workshop <ExternalLink size={14} aria-hidden="true" /></a></> : store ? <a href={`https://store.steampowered.com/app/${store}/`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4">{id === "Core" ? "Base game" : "DLC"} on Steam <ExternalLink size={14} aria-hidden="true" /></a> : <span className={c.label}>Local mod · Workshop link unavailable</span>}
        </div></li>;
      })}</ul>
      {!mods.length && <p role="status" className={`mt-4 text-sm ${c.label}`}>{data.mods.length ? "No mods match your search." : "Waiting for the world creator to submit the server modlist."}</p>}
    </section>
  </div>;
}
