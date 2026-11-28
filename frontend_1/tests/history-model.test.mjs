import test from "node:test";
import assert from "node:assert/strict";
import { historyChart } from "../src/views/history-model.mjs";
const start=Date.parse("2026-11-27T08:00:00Z");
const HOUR=3600000;
const data={start:new Date(start).toISOString(),end:new Date(start+24*HOUR).toISOString(),samples:[
  {sampled_at:new Date(start).toISOString(),player_count:0,online_players:[]},
  {sampled_at:new Date(start+HOUR).toISOString(),player_count:2,online_players:["alice","bob"]},
]};
test("24-hour view has 24 exact hourly intervals without inventing missing observations",()=>{
  const model=historyChart(data,"players","",[["Players","amber"]]);
  assert.equal(model.hourly.length,24);
  assert.equal(model.ticks.length,25);
  for(let i=1;i<model.ticks.length;i++)assert.equal(model.ticks[i]-model.ticks[i-1],HOUR);
  assert.deepEqual(model.hourly[0].values,[0]);
  assert.deepEqual(model.hourly[1].values,[2]);
  assert.deepEqual(model.hourly[2].values,[null]);
  assert.equal(model.series[0].line.includes("L"),false,"must not connect across a one-hour sampling gap");
});
test("RAM gaps stay missing and uptime paths split at a restart",()=>{
  const resources=[
    {sampled_at:new Date(start).toISOString(),ram_used_bytes:null,ram_available_bytes:2**30,game_uptime_seconds:300,game_boot_id:"old"},
    {sampled_at:new Date(start+60000).toISOString(),ram_used_bytes:2**29,ram_available_bytes:null,game_uptime_seconds:10,game_boot_id:"new"},
  ];
  const ram=historyChart({...data,resources},"ram","",[["Used","amber"],["Available","green"]]);
  assert(!ram.series.some(series=>series.line.includes("NaN")));
  assert.deepEqual(ram.hourly[0].values,[.5,1]);
  const uptime=historyChart({...data,resources},"uptime","",[["Uptime","amber"]]);
  assert.equal(uptime.series[0].line.includes("L"),false);
});
test("longer ranges keep hourly resolution and player filters keep observed zeroes",()=>{
  const model=historyChart({...data,end:new Date(start+7*24*HOUR).toISOString()},"players","bob",[["Players","amber"]]);
  assert.equal(model.hourly.length,168);
  assert.deepEqual(model.hourly[0].values,[0]);
  assert.deepEqual(model.hourly[1].values,[1]);
});
