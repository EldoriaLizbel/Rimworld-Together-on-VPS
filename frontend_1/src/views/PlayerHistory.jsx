"use client";

import { useMemo } from "react";
import { usePolling } from "./GamePage";
import { chart, historyChart } from "./history-model.mjs";

const periods = [["24h", "24 hours"], ["3d", "3 days"], ["7d", "7 days"]];
const definitions = [["Players", "var(--accent)"]];
const date = new Intl.DateTimeFormat(undefined, {year: "numeric", month: "short", day: "numeric"});
const time = new Intl.DateTimeFormat(undefined, {hour: "2-digit", minute: "2-digit"});

export default function PlayerHistory({ c, period, setPeriod }) {
  const { data, error } = usePolling(`homepage-history?period=${period}`, 60000);
  const model = useMemo(() => historyChart(data, "players", "", definitions), [data]);
  return <div className="grid content-start gap-2">
    <div role="group" aria-label="Player history period" className="flex flex-wrap gap-2">
      {periods.map(([id, label]) => <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)}
        className={`rounded-md border px-2 text-xs font-semibold ${period === id ? c.navActive : c.btnGhost}`}>{label}</button>)}
    </div>
    {error && <p role="alert" className={`text-sm ${c.error}`}>{error}</p>}
    {model ? <>
      <svg className="rt-home-history-chart" viewBox="0 0 532 188" role="img" aria-label={`Players online over time with ${model.hourly.length} hourly divisions`}>
        <g fill="currentColor" fontSize="12">
          <text x={8} y={12}>Players</text>
          {model.steps.map(value => <g key={value}>
            <line x1={chart.left} x2={chart.right} y1={model.y(value)} y2={model.y(value)} stroke="currentColor" opacity=".18" />
            <text x={chart.left - 8} y={model.y(value) + 4} textAnchor="end">{value.toLocaleString()}</text>
          </g>)}
          {model.ticks.map((tick, index) => <line key={tick} data-hour-grid="true" x1={model.x(tick)} x2={model.x(tick)}
            y1={chart.top} y2={chart.bottom} stroke="currentColor" opacity={index % 6 === 0 ? ".24" : ".12"}>
            <title>{new Date(tick).toLocaleString()}</title>
          </line>)}
        </g>
        <path d={model.series[0].line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <p data-chart-date="true" className={`text-center text-xs ${c.label}`}>Date: {date.formatRange(model.start, model.end)}</p>
      <details className={`text-xs ${c.label}`}>
        <summary className="min-h-8 cursor-pointer py-2">View hourly data</summary>
        <table className="w-full text-left" aria-label="Hourly player counts">
          <caption className="sr-only">Last observed player count in each hour. Missing intervals have no data.</caption>
          <thead className={c.tableHead}><tr><th scope="col" className="p-2">Hour</th><th scope="col" className="p-2">Players</th></tr></thead>
          <tbody>{model.hourly.map(hour => <tr key={hour.start} className={c.tableRow}>
            <th scope="row" className="p-2 font-normal">{new Date(hour.start).toLocaleDateString()} {time.format(hour.start)}–{time.format(hour.end)}</th>
            <td className="p-2 tabular-nums">{hour.values[0] ?? "No data"}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </> : <p role="status" className={`text-sm ${c.label}`}>{data ? "No player history in this period yet." : "Loading player history…"}</p>}
  </div>;
}
