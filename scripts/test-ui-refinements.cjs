const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const end=Date.parse('2026-11-28T09:00:00Z'), start=end-86400000;
 const server={name:'RimWorld Together',host_address:'154.215.14.164',host_port:25555,max_players:100};
 const settings={
  'Configs/ServerConfig.json':{Name:'Test server',MaxPlayers:100},
  'Configs/DifficultyConfig.json':{IsDifficultyEnforced:false,...Object.fromEntries(Array.from({length:45},(_,i)=>['Setting'+i,i]))},
  'Configs/Actions/Site.json':{IsEnabled:false},'Configs/Actions/Raid.json':{IsEnabled:false},'Configs/Actions/Event.json':{IsEnabled:false},
  'Assets/WorldValuesFile.json':{SeedString:'shared-world'},World:{SeedString:'shared-world'},
 };
 const home={server,status:'ready',version:'26.10.15.1',players:1,world_initialized:true,started_at:new Date(start).toISOString(),heartbeat_at:new Date(end).toISOString(),mods:[],roster:[{username:'demo',online:true}],settings};
 const editable={'Configs/ServerConfig.json':{Name:['text',40],MaxPlayers:['integer',1000]},'Configs/DifficultyConfig.json':{IsDifficultyEnforced:['boolean',null]},'Configs/Actions/Site.json':{IsEnabled:['boolean',null]},'Configs/Actions/Raid.json':{IsEnabled:['boolean',null]},'Configs/Actions/Event.json':{IsEnabled:['boolean',null]}};
 let writes=0;
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url());const action=url.pathname.split('/').pop();let result;
  if(route.request().method()!=='GET')writes++;
  if(url.pathname==='/api/auth/me')result={user:{username:'demo-admin',role:'superuser'}};
  else if(action==='homepage'||action==='overview')result=home;
  else if(action==='config')result={snapshot:{revision:'a'.repeat(64),settings},editable,staged:{changes:[]}};
  else if(action==='logs')result={logs:[],next:null};
  else if(action==='worker-health')result={services:[],host:{},checked_at:new Date(end).toISOString()};
  else if(action==='online-history'){
   const hours={'24h':24,'3d':72,'7d':168}[url.searchParams.get('period')];const first=end-hours*3600000;
   result={start:new Date(first).toISOString(),end:new Date(end).toISOString(),samples:Array.from({length:hours*60},(_,i)=>({sampled_at:new Date(first+i*60000).toISOString(),player_count:Math.floor(i/180)%3,online_players:i%2?['demo']:[]})),resources:[]};
  }else throw Error('Unexpected UI request: '+url.pathname);
  await route.fulfill({json:result});
 });
 const base=process.env.TEST_UI_URL || 'http://localhost:3101';
 await page.goto(base);await page.getByRole('heading',{name:'Server mods'}).waitFor();
 for(const width of [375,768,1024,1440]){
  await page.setViewportSize({width,height:1000});
  await page.getByLabel('View settings').selectOption('World');
  const before=await page.getByRole('heading',{name:'Server mods'}).evaluate(node=>node.getBoundingClientRect().top+window.scrollY);
  const playerBefore=await page.locator('.rt-homepage-players').boundingBox();
  await page.getByLabel('View settings').selectOption('Configs/DifficultyConfig.json');
  const after=await page.getByRole('heading',{name:'Server mods'}).evaluate(node=>node.getBoundingClientRect().top+window.scrollY);
  const playerAfter=await page.locator('.rt-homepage-players').boundingBox();
  assert.equal(after,before);assert.equal(playerAfter.height,playerBefore.height);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.screenshot({path:path.resolve('../../outputs/ui2-homepage-fixed.png'),fullPage:true});
 await page.goto(base+'/?view=config');
 await page.getByRole('heading',{name:'Game access password',exact:true}).waitFor();
 const access=await page.getByRole('heading',{name:'Game access password',exact:true}).boundingBox();
 const factory=await page.getByRole('heading',{name:'Factory reset',exact:true}).boundingBox();
 const tabs=await page.getByRole('tablist').boundingBox();assert(access.y<tabs.y&&factory.y<tabs.y);
 await page.getByRole('textbox',{name:'Server name',exact:true}).fill('Unsaved draft survives tabs');
 await page.getByRole('tab',{name:'Server and backups'}).focus();await page.keyboard.press('ArrowRight');
 assert.equal(await page.getByRole('tab',{name:'World and difficulty'}).getAttribute('aria-selected'),'true');
 await page.getByRole('tab',{name:'Player interactions'}).click();
 for(const name of ['Sites','Player raids','Player-sent events'])assert.equal(await page.getByRole('group',{name,exact:true}).getByRole('switch').isChecked(),false);
 await page.getByRole('tab',{name:'Server and backups'}).click();assert.equal(await page.getByRole('textbox',{name:'Server name',exact:true}).inputValue(),'Unsaved draft survives tabs');
 await page.getByRole('button',{name:'Discard edits',exact:true}).click();
 await page.getByRole('button',{name:'Factory reset',exact:true}).click();assert(await page.getByRole('button',{name:'Reset world',exact:true}).isDisabled());await page.getByRole('button',{name:'Cancel',exact:true}).click();
 for(const mode of ['dark','light']){
  if(mode==='light')await page.getByRole('button',{name:'Switch to light mode'}).click();
  await page.screenshot({path:path.resolve(`../../outputs/ui2-config-${mode}.png`),fullPage:true});
  for(const width of [375,768,1024,1440]){await page.setViewportSize({width,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 }
 await page.goto(base+'/?view=worker');await page.locator('[data-chart-date]').waitFor();
 assert.equal(await page.locator('[data-hour-grid]').count(),25);assert.equal(await page.locator('[data-chart-date]').count(),1);
 assert(!/Nov|AM|PM/.test(await page.locator('.rt-history-chart').locator('text').allTextContents().then(values=>values.join(' '))));
 await page.getByText('View hourly data',{exact:true}).click();assert.equal(await page.getByRole('region',{name:'Hourly history data'}).locator('tbody tr').count(),24);
 await page.getByRole('button',{name:'3 days',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-hour-grid]').length===73);
 await page.getByRole('button',{name:'24 hours',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-hour-grid]').length===25);
 await page.screenshot({path:path.resolve('../../outputs/ui2-hourly-chart.png'),fullPage:true});
 assert.equal(writes,0);assert.deepEqual(errors,[]);await browser.close();
 console.log('PASS UI: 24 hourly columns/one date caption, accessible data table, stable Homepage boxes, top access/reset controls, keyboard tabs, draft preservation, mobile widths, dark/light themes, no destructive requests.');
})().catch(error=>{console.error(error);process.exit(1)});
