const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let role = 'user';
  let users = [{username:'admin',role:'superuser'}, {username:'alice',role:'user'}, {username:'bob',role:'user'}];
  let operation = null;
  const player = username => ({username,colony_name:username + ' colony',settlement_tiles:[12],last_save:'2026-11-28T08:00:00Z',can_reset:true});
  let players = [player('alice'),player('bob')];
  const overview = { status:'ready',version:'26.8.31.1',started_at:'2026-11-28T07:30:00Z',heartbeat_at:'2026-11-28T08:00:00Z',world_initialized:true,players:2,
    server:{name:'RimWorld Together',description:'A shared world for your next colony.',host_address:'154.215.14.164',host_port:25555,max_players:8},
    mods:[{ModID:'2009463077',ModName:'Harmony'},{ModID:'Core',ModName:'Core'},{ModID:'3005289691',ModName:'RimWorld Together'}],
    settings:{World:{SeedString:'shared-world',PlanetCoverage:0.3},'Configs/ServerConfig.json':{Name:'RimWorld Together',MaxPlayers:8}},
    roster:[{username:'alice',colony_name:'Alice colony',online:true},{username:'bob',online:false}] };
  const failures=[]; page.on('pageerror', error=>failures.push(error.message));
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()); const endpoint = url.pathname;
    let result;
    if (endpoint === '/api/auth/me') result={user:{username:'admin',role}};
    else if (endpoint === '/api/game/homepage') result=overview;
    else if (endpoint === '/api/users') result={users};
    else if (endpoint.startsWith('/api/users/') && route.request().method()==='DELETE') {users=users.filter(user=>user.username!==decodeURIComponent(endpoint.split('/').pop()));result={ok:true};}
    else if (endpoint === '/api/game/players') result={players};
    else if (endpoint === '/api/game/overview') result={...overview,operation};
    else if (endpoint === '/api/game/player-saves') result={username:'alice',native_path:'Assets/Saves/alice.json',saves:Array.from({length:6},(_,i)=>({id:String(i).padStart(32,'0'),created_at:new Date(Date.UTC(2026,10,28,8-i)).toISOString(),bytes:5200000,files:['save','settlement','map']}))};
    else if (['/api/game/player-restore','/api/game/player-delete'].includes(endpoint)) {
      operation={id:'feature-operation',kind:endpoint.split('/').pop(),status:'applied'};
      result={operation:{...operation,status:'pending'}};
      if (endpoint.endsWith('player-delete')) setTimeout(()=>{players=players.filter(item=>item.username!=='alice')},4000);
    } else throw Error('Unexpected request ' + endpoint);
    await route.fulfill({json:result});
  });
  await page.goto('http://localhost:3100/?view=config');
  await page.getByRole('heading',{name:'Homepage',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Server mods'}).waitFor();
  assert.equal(await page.getByRole('navigation').getByRole('link').count(),1);
  assert.equal(await page.getByRole('link',{name:'Workshop',exact:true}).first().getAttribute('href'),'https://steamcommunity.com/sharedfiles/filedetails/?id=2009463077');
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({path:path.resolve('../../outputs/homepage-mobile.png'),fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
  await page.screenshot({path:path.resolve('../../outputs/homepage-desktop.png'),fullPage:true});
  role='superuser';
  await page.goto('http://localhost:3100/?view=accounts');
  await page.getByRole('heading',{name:'Dashboard users'}).waitFor();
  await page.getByRole('button',{name:'Delete bob',exact:true}).click();
  await page.getByRole('button',{name:'Delete account',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Deleted dashboard account bob.'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Delete bob',exact:true}).count(),0);
  await page.getByRole('button',{name:'Save history',exact:true}).first().click();
  await page.getByRole('link',{name:'Download .rws',exact:true}).first().waitFor();
  assert.equal(await page.getByRole('link',{name:'Download .rws',exact:true}).count(),6);
  await page.getByRole('button',{name:'Restore',exact:true}).nth(2).click();
  await page.getByRole('dialog').getByText(/server restarts briefly/).waitFor();
  await page.getByRole('button',{name:'Restore this save',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Restored save for alice.'}).waitFor();
  await page.getByRole('button',{name:'Delete in-game player alice',exact:true}).click();
  await page.getByRole('dialog').getByRole('textbox').fill('alice');
  await page.getByRole('button',{name:'Delete player',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Deleted player alice.'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Delete in-game player alice',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Delete in-game player bob',exact:true}).count(),1);
  assert.deepEqual(failures,[]);
  await browser.close();
  console.log('PASS: player-only Homepage, admin navigation, official mod links, mobile overflow, six save links, restore confirmation, immediate dashboard/game deletion, no browser errors.');
})().catch(error=>{console.error(error);process.exit(1)});
