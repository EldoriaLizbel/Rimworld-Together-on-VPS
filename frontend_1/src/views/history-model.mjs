export const chart = { left: 62, right: 510, top: 18, bottom: 178 };
const HOUR = 3600000;
const number = value => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

export function historyChart(data, mode, player, definitions) {
  if (!data) return null;
  const start = Date.parse(data.start), end = Date.parse(data.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const source = mode === "players" ? data.samples || [] : data.resources || [];
  const values = sample => mode === "players" ? [player ? Number((sample.online_players || []).includes(player)) : number(sample.player_count)]
    : mode === "ram" ? [sample.ram_used_bytes, sample.ram_available_bytes].map(value => number(value) === null ? null : value / 2 ** 30)
      : [number(sample.game_uptime_seconds) === null ? null : sample.game_uptime_seconds / 3600];
  const points = source.map(sample => ({ at: Date.parse(sample.sampled_at), boot: sample.game_boot_id, values: values(sample) }))
    .filter(point => point.at >= start && point.at <= end).sort((a,b) => a.at - b.at);
  if (!points.some(point => point.values.some(value => value !== null))) return null;
  const peak = points.reduce((max, point) => Math.max(max, ...point.values.filter(value => value !== null)), 0);
  const step = mode === "players" ? Math.max(1, Math.ceil(peak / 4)) : Math.max(.25, Math.ceil(peak) / 4);
  const top = Math.max(1, Math.ceil(peak / step)) * step;
  const x = time => chart.left + (time - start) / (end - start) * (chart.right - chart.left);
  const y = value => chart.bottom - value / top * (chart.bottom - chart.top);
  const series = definitions.map(([label,color],index) => {
    let last=null, line="";
    for (const point of points) {
      const value=point.values[index];
      if (value === null) {last=null;continue;}
      const linked=last && point.at-last.at<=120000 && (mode!=="uptime" || last.boot===point.boot);
      line+=`${linked?"L":"M"}${x(point.at)},${y(value)}${linked?"":"h0.1"}`;
      last=point;
    }
    return {label,color,line};
  });
  const hours = Math.ceil((end-start)/HOUR);
  const ticks = Array.from({length:hours+1},(_,i)=>Math.min(end,start+i*HOUR));
  const hourly = Array.from({length:hours},(_,i)=>({start:ticks[i],end:ticks[i+1],values:definitions.map(()=>null),samples:0}));
  for (const point of points) {
    const bucket=hourly[Math.min(hours-1,Math.floor((point.at-start)/HOUR))];
    bucket.samples++;
    point.values.forEach((value,index)=>{if(value!==null)bucket.values[index]=value;});
  }
  return {x,y,series,hourly,start,end,steps:Array.from({length:Math.round(top/step)+1},(_,i)=>i*step),ticks,latest:points.at(-1)};
}
