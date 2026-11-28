"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Users, Plus, Pencil, Trash2, X, Loader2, RefreshCw, Gamepad2 } from "lucide-react";
import { gameRequest, usePolling } from "./GamePage";
import ConfirmAction from "./ConfirmAction";

const ROLES = ["superuser", "user"];

export default function ConfigurePage({ c, me, onSelfChanged }) {
  return (
    <div className="rt-worker">
      <section className={`rt-panel min-w-0 rounded-xl p-4 ${c.card} ${c.title}`}>
        <UserTab c={c} me={me} onSelfChanged={onSelfChanged} />
      </section>
      <GamePlayers c={c} />
    </div>
  );
}

function GamePlayers({ c }) {
  const [refresh, setRefresh] = useState(0);
  const { data, error } = usePolling("players", 3000, refresh);
  const { data: overview } = usePolling("overview", 2000, refresh);
  const [target, setTarget] = useState(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [deleted, setDeleted] = useState([]);
  useEffect(() => {
    const result = overview?.operation;
    if (!pending || result?.id !== pending.id || !["applied", "rejected"].includes(result.status)) return;
    if (result.status === "applied") {
      setNotice(`${pending.kind === "player-delete" ? "Deleted player" : pending.kind === "player-restore" ? "Restored save for" : "Reset gameplay data for"} ${pending.username}.`);
      if (pending.kind === "player-delete") { setDeleted(list => [...list, pending.username]); setExpanded(null); }
    } else setFailure(result.message || "The operation could not be confirmed.");
    setPending(null);
    setRefresh(count => count + 1);
  }, [pending, overview]);
  useEffect(() => {
    if (data) setDeleted(list => list.filter(username => data.players.some(player => player.username === username)));
  }, [data]);

  async function submitOperation() {
    const operationTarget = target;
    setTarget(null); setBusy(true); setFailure(""); setNotice("");
    try {
      const { operation } = await gameRequest(operationTarget.kind, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: operationTarget.username, confirm: operationTarget.kind,
          ...(operationTarget.snapshot ? { snapshot: operationTarget.snapshot } : {}) }),
      });
      setPending({ id: operation.id, ...operationTarget });
      setNotice(`Waiting for the server to finish the operation for ${operationTarget.username}…`);
      setRefresh(count => count + 1);
    } catch (problem) { setFailure(problem.message); }
    finally { setBusy(false); }
  }
  const disabled = busy || Boolean(pending) || overview?.status !== "ready" || ["pending", "waiting"].includes(overview?.operation?.status);
  const players = (data?.players || []).filter(player => !deleted.includes(player.username));
  return <section className={`rt-panel grid min-w-0 gap-3 rounded-xl p-4 ${c.card} ${c.title}`}>
    <div><h2 className="flex items-center gap-2.5 text-lg font-semibold"><Gamepad2 size={18} aria-hidden="true" /> In-game players</h2>
      <p className={`mt-1 text-sm ${c.label}`}>Keep the latest 6 captured saves per player. Restore or delete one player without resetting the shared world.</p></div>
    {(failure || error) && <p role="alert" className={`rounded-lg p-2 text-sm ${c.error}`}>{failure || error}</p>}
    {notice && <p role="status" className={`text-sm ${c.label}`}>{notice}</p>}
    {players.length ? <ul className="grid gap-3">{players.map(player => <li key={player.username} className="rounded-lg border border-[color:var(--border)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h3 className="break-all text-sm font-semibold">{player.username}</h3>
        {player.colony_name && <p className={`text-sm ${c.label}`}>{player.colony_name}</p>}<p className={`mt-1 text-xs ${c.label}`}>{player.settlement_tiles.length} settlements · Last save {toDisplay(player.last_save)}</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="rt-button" aria-expanded={expanded === player.username} onClick={() => setExpanded(value => value === player.username ? null : player.username)}>Save history</button>
          <button type="button" className="rt-button rt-danger-button" disabled={disabled || !player.can_reset} onClick={() => setTarget({kind:"player-reset",username:player.username})}>Reset data</button>
          <button type="button" className="rt-icon-button text-[color:var(--danger)]" disabled={disabled || !player.can_reset} aria-label={`Delete in-game player ${player.username}`} onClick={() => setTarget({kind:"player-delete",username:player.username})}><Trash2 size={16} aria-hidden="true" /></button></div></div>
      {expanded === player.username && <SaveHistory key={`${player.username}-${refresh}`} c={c} username={player.username} disabled={disabled} onRestore={save => setTarget({kind:"player-restore",username:player.username,snapshot:save.id,created_at:save.created_at})} />}
    </li>)}</ul> : <p role="status" className={`text-sm ${c.label}`}>{data ? "No players have registered in-game yet." : "Loading game players…"}</p>}
    {target && <ConfirmAction c={c} title={target.kind === "player-restore" ? `Restore a save for ${target.username}?` : target.kind === "player-delete" ? `Delete player ${target.username}?` : `Reset gameplay data for ${target.username}?`}
      message={target.kind === "player-restore" ? `Restore the save captured ${new Date(target.created_at).toLocaleString()}, including this player’s settlements, sites and maps. The server restarts briefly and all connected players must reconnect. The current data is backed up first.` : target.kind === "player-delete" ? "Delete this game login, active save, settlements, sites and maps. A recovery backup is kept on the server. The server restarts briefly and connected players must reconnect." : "Disconnect this player and reset their active save, settlements and sites. Their game login remains available and their latest save is backed up first."}
      label={target.kind === "player-restore" ? "Restore this save" : target.kind === "player-delete" ? "Delete player" : "Reset player data"}
      confirmText={target.kind === "player-delete" ? target.username : undefined} onCancel={() => setTarget(null)} onConfirm={submitOperation} />}
  </section>;
}

function SaveHistory({ c, username, disabled, onRestore }) {
  const { data, error } = usePolling(`player-saves?username=${encodeURIComponent(username)}`, 5000);
  return <div className="mt-4 border-t border-[color:var(--border)] pt-3">
    <p className={`break-all text-xs ${c.label}`}>Native location: {data?.native_path || `Assets/Saves/${username}.json`}</p>
    <p className={`mt-1 text-xs ${c.label}`}>Download .rws to your RimWorld Saves folder for local loading. Native .zip contains the server save and related player files. History starts when this feature is enabled.</p>
    <p className={`mt-2 text-sm ${c.label}`}>After restoring, reconnect and select the restored server save if offered a choice. Loading an older local copy can replace restored progress.</p>
    {error && <p role="alert" className={`mt-2 text-sm ${c.error}`}>{error}</p>}
    {data?.saves.length ? <ol className="mt-2 divide-y divide-[color:var(--border)]">{data.saves.map((save,index) => {
      const query = `username=${encodeURIComponent(username)}&snapshot=${save.id}`;
      return <li key={save.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-medium">{new Date(save.created_at).toLocaleString()}{index === 0 ? " · Latest captured" : ""}</p><p className={`text-xs tabular-nums ${c.label}`}>{(save.bytes / 1024 / 1024).toFixed(2)} MB · {save.files.length} files</p></div>
        <div className="flex flex-wrap items-center gap-3"><a className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/api/game/player-save-file?${query}&format=rws`} download>Download .rws</a><a className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/api/game/player-save-file?${query}&format=native`} download>Native .zip</a><button type="button" className="rt-button" disabled={disabled} onClick={() => onRestore(save)}>Restore</button></div></li>;
    })}</ol> : <p role="status" className={`mt-3 text-sm ${c.label}`}>{data ? "No captured saves yet. The next stable save uploaded by this player will appear here automatically." : "Loading save history…"}</p>}
  </div>;
}

/* ── helpers ─────────────────────────────────────────────────────── */

/** "2026-11-12 21:23:31.193634" → "2026-11-12 21:23:31" */
const toDisplay = (v) => (v ? v.slice(0, 19) : "—");

async function api(path, init) {
  const res = await fetch(path, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function RoleBadge({ c, role }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${role === "superuser" ? c.badgeSuper : c.badgeUser}`}>
      {role || "—"}
    </span>
  );
}

/* ── User tab ────────────────────────────────────────────────────── */

function UserTab({ c, me, onSelfChanged }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);   // null | { mode: "create" } | { mode: "edit", user }
  const [deleting, setDeleting] = useState(null); // username being deleted
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [notice, setNotice] = useState("");
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true); setError("");
    try { const result = await api("/api/users"); if (version === loadVersion.current) setUsers(result.users); }
    catch (e) { if (version === loadVersion.current) setError(e.message); }
    finally { if (version === loadVersion.current) setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let cancelled = false;
    let timer;
    async function refreshAccounts() {
      if (document.visibilityState === "visible" && !editing && !deleting) await load();
      if (!cancelled) timer = setTimeout(refreshAccounts, 5000);
    }
    timer = setTimeout(refreshAccounts, 5000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [load, editing, deleting]);

  async function remove() {
    const u = confirmDelete;
    setConfirmDelete(null);
    ++loadVersion.current;
    setLoading(false);
    setDeleting(u.username); setError("");
    try {
      await api(`/api/users/${encodeURIComponent(u.username)}`, { method: "DELETE" });
      setUsers((list) => list.filter((x) => x.username !== u.username));
      setNotice(`Deleted dashboard account ${u.username}.`);
    } catch (e) { setError(e.message); }
    finally { setDeleting(null); }
  }

  function saved(user, prevUsername) {
    ++loadVersion.current;
    setLoading(false);
    setEditing(null);
    if (prevUsername === me.username) onSelfChanged();
    setUsers(list => [...(list || []).filter(item => item.username !== prevUsername), user].sort((a,b) => a.username.localeCompare(b.username)));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <Users size={18} aria-hidden="true" className="text-[color:var(--accent)]" /> Dashboard users
          </h2>
          <p className={`text-xs ${c.muted}`}>
            {users ? `${users.length} account${users.length === 1 ? "" : "s"}` : "Loading…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} disabled={loading} aria-label="Refresh accounts"
            className="rt-icon-button">
            <RefreshCw size={16} aria-hidden="true" className={loading ? "animate-spin" : ""} />
          </button>
          <button type="button" onClick={() => setEditing({ mode: "create" })} className="rt-button">
            <Plus size={16} strokeWidth={2.25} aria-hidden="true" /> Add user
          </button>
        </div>
      </div>

      {error && <p role="alert" className={`rounded-lg px-3 py-2 text-xs ${c.error}`}>{error}</p>}
      {notice && <p role="status" className={`text-sm ${c.label}`}>{notice}</p>}

      <div tabIndex={0} role="region" aria-label="Dashboard users table" className="rt-table-scroll overflow-x-auto rounded-lg">
        <table className="w-full min-w-[425px] text-left text-xs">
          <thead className={`text-xs uppercase tracking-wide ${c.tableHead}`}>
            <tr>
              <th className="px-3 py-2.5 font-medium">Username</th>
              <th className="px-3 py-2.5 font-medium">Role</th>
              <th className="px-3 py-2.5 font-medium">Account activity</th>
              <th className="px-3 py-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.username} className={`transition ${c.tableRow}`}>
                <td className="px-3 py-2.5 font-medium">
                  {u.username}
                  {u.username === me.username && <span className={`ml-2 text-xs ${c.muted}`}>(you)</span>}
                  {u.nickname && <span className={`block font-normal ${c.label}`}>{u.nickname}</span>}
                </td>
                <td className="px-3 py-2.5"><RoleBadge c={c} role={u.role} /></td>
                <td className="px-3 py-2.5 tabular-nums">
                  <div>Created {toDisplay(u.created_at)}</div>
                  <div className={c.label}>Last login {toDisplay(u.last_login)}</div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setEditing({ mode: "edit", user: u })}
                      title={`Edit ${u.username}`} aria-label={`Edit ${u.username}`}
                      className={`rt-icon-button ${c.iconBtn}`}>
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button onClick={() => setConfirmDelete(u)} disabled={u.username === me.username || Boolean(deleting)}
                      title={u.username === me.username ? "You can't delete yourself" : `Delete ${u.username}`}
                      aria-label={`Delete ${u.username}`}
                      className={`rt-icon-button disabled:opacity-40 ${c.iconBtnDanger}`}>
                      {deleting === u.username ? <Loader2 size={15} aria-hidden="true" className="animate-spin" /> : <Trash2 size={15} aria-hidden="true" />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {users?.length === 0 && (
              <tr className={c.tableRow}><td colSpan={4} className={`px-3 py-8 text-center ${c.muted}`}>No users yet.</td></tr>
            )}
            {!users && (
              <tr className={c.tableRow}><td colSpan={4} className={`px-3 py-8 text-center ${c.muted}`}>
                {loading ? "Loading users…" : "—"}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <UserModal c={c} editing={editing} me={me} onClose={() => setEditing(null)} onSaved={saved} />
      )}
      {confirmDelete && <ConfirmAction c={c} title={`Delete dashboard account ${confirmDelete.username}?`}
        message="This removes dashboard access and invalidates this account’s sessions. Its in-game player is managed separately below."
        label="Delete account" onCancel={() => setConfirmDelete(null)} onConfirm={remove} />}
    </div>
  );
}

function UserModal({ c, editing, me, onClose, onSaved }) {
  const isEdit = editing.mode === "edit";
  const orig = editing.user || {};
  const roleLocked = isEdit && orig.username === me.username && me.role === "superuser";
  const [form, setForm] = useState({
    username:   orig.username || "",
    nickname:   orig.nickname || "",
    password:   "",
    role:       orig.role || "user",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef(null);
  const usernameRef = useRef(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    usernameRef.current.focus();
    return () => dialog.close();
  }, []);

  function dismiss() {
    dialogRef.current.close();
    onClose();
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const body = { username: form.username, nickname: form.nickname, password: form.password, role: form.role };
    try {
      const { user } = await api(isEdit ? `/api/users/${encodeURIComponent(orig.username)}` : "/api/users", {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      dialogRef.current.close();
      onSaved(user, orig.username);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const field = `h-10 w-full rounded-lg px-3 text-sm outline-none transition ${c.input}`;
  const lbl = `mb-1 block text-xs font-medium ${c.label}`;

  return (
    <dialog ref={dialogRef} className={`rt-dialog rounded-xl ${c.modal}`} aria-labelledby="user-modal-title"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}>
      <form onSubmit={submit} className="p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="user-modal-title" className="text-xl font-semibold tracking-tight">
            {isEdit ? `Edit user "${orig.username}"` : "Add user"}
          </h2>
          <button type="button" onClick={dismiss} aria-label="Close" className="rt-icon-button"><X size={18} aria-hidden="true" /></button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="sm:col-span-1">
            <span className={lbl}>Username *</span>
            <input ref={usernameRef} className={field} value={form.username} onChange={set("username")} required
              autoComplete="off" maxLength={64} />
          </label>
          <label>
            <span className={lbl}>Nickname</span>
            <input className={field} value={form.nickname} onChange={set("nickname")} maxLength={100} />
          </label>
          <label>
            <span className={lbl}>Password {isEdit ? "" : "*"}</span>
            <input className={field} type="password" value={form.password} onChange={set("password")}
              autoComplete="new-password" maxLength={72} required={!isEdit}
              placeholder={isEdit ? "Leave blank to keep current" : ""} />
          </label>
          <label>
            <span className={lbl}>Role *</span>
            <select className={field} value={form.role} disabled={roleLocked} onChange={set("role")}
              aria-describedby={roleLocked ? "own-role-help" : undefined}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            {roleLocked && <span id="own-role-help" className={`mt-1 block text-xs ${c.label}`}>Your role is locked.</span>}
          </label>
        </div>

        {error && <p role="alert" className={`mt-3 rounded-lg px-3 py-2 text-xs ${c.error}`}>{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={dismiss} className={`rounded-lg px-4 text-sm font-semibold ${c.btnGhost}`}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rt-button">
            {busy && <Loader2 size={14} aria-hidden="true" className="animate-spin" />}
            {busy ? "Saving…" : isEdit ? "Save changes" : "Create user"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

