const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    let signedIn=false, submitted;
    const end=Date.now();
    const home={status:'ready',version:'26.10.15.1',players:3,world_initialized:true,started_at:new Date(end-86400000).toISOString(),heartbeat_at:new Date(end).toISOString(),
      server:{name:'Together community',description:'Build a colony in a shared world.',host_address:'203.0.113.10',host_port:25555,max_players:20},
      roster:[{username:'Alice',colony_name:'Silver River',online:true},{username:'Bob',colony_name:'Northern Ridge',online:false},{username:'Claire',online:true}],
      settings:{World:{SeedString:'shared-world',PlanetCoverage:0.3},'Configs/ServerConfig.json':{Name:'Together community',MaxPlayers:20}},
      mods:[{ModID:'2009463077',ModName:'Harmony'},{ModID:'Core'},{ModID:'ludeon.rimworld.biotech'},{ModID:'Royalty'},{ModID:'Ideology'},{ModID:'Anomaly'},{ModID:'Odyssey'},
        {ModID:'3005289691',ModName:'RimWorld Together'},{ModID:'local.example',ModName:'Local example'}]};
    await page.route('**/api/**',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.pathname==='/api/auth/me')return route.fulfill({json:{user:signedIn?{username:'Alice',role:'user'}:null}});
      if(url.pathname==='/api/auth/login'){
        submitted=req.postDataJSON();signedIn=true;
        return route.fulfill({json:{user:{username:'Alice',role:'user'}}});
      }
      if(url.pathname==='/api/game/homepage')return route.fulfill({json:home});
      if(url.pathname==='/api/game/homepage-history'){
        const hours={'24h':24,'3d':72,'7d':168}[url.searchParams.get('period')];
        const first=end-hours*3600000;
        return route.fulfill({json:{start:new Date(first).toISOString(),end:new Date(end).toISOString(),
          samples:Array.from({length:hours*60},(_,i)=>({sampled_at:new Date(first+i*60000).toISOString(),player_count:1+Math.floor(i/120)%3}))}});
      }
      throw Error('Unexpected browser request '+url.pathname);
    });
    const base=process.env.TEST_UI_URL||'http://localhost:3104';
    await page.goto(base);
    const remember=page.getByRole('checkbox',{name:'Remember me for 30 days'});
    await remember.waitFor();assert.equal(await remember.isChecked(),false);
    assert.equal(await page.getByRole('textbox',{name:'Username',exact:true}).getAttribute('autocomplete'),'username');
    assert.equal(await page.locator('#password').getAttribute('autocomplete'),'current-password');
    await page.screenshot({path:path.resolve(__dirname,'../docs/screenshots/sign-in.png'),fullPage:true});
    await page.getByRole('textbox',{name:'Username',exact:true}).fill('Alice');await page.locator('#password').fill('fixture-login-only');
    await remember.check();await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('heading',{name:'Server mods'}).waitFor();assert.equal(submitted.remember,true);
    assert.equal(await page.evaluate(()=>Object.values(localStorage).some(value=>value.includes('fixture-login-only'))),false);
    assert.equal(await page.getByRole('navigation').getByRole('link').count(),1);
    const players=page.locator('.rt-homepage-players');
    assert.match(await players.getByLabel('Player counts').innerText(),/Registered\s+3[\s\S]*Online\s+2[\s\S]*Offline\s+1/);
    await players.getByLabel('Show players').selectOption('online');assert.equal(await players.getByRole('listitem').count(),2);
    await players.getByLabel('Show players').selectOption('offline');assert.equal(await players.getByRole('listitem').count(),1);assert.match(await players.innerText(),/Bob/);
    await players.getByLabel('Show players').selectOption('all');
    const editions=page.getByRole('list',{name:'Game and DLC',exact:true}),mods=page.getByRole('list',{name:'Server mods',exact:true});
    assert.equal(await editions.getByRole('listitem').count(),6);assert.equal(await mods.getByRole('listitem').count(),3);
    assert.equal(await editions.getByRole('link',{name:'View Biotech on Steam'}).getAttribute('href'),'https://store.steampowered.com/app/1826140/');
    assert.equal(await mods.getByRole('link',{name:'Workshop',exact:true}).first().getAttribute('href'),'https://steamcommunity.com/sharedfiles/filedetails/?id=2009463077');
    assert((await editions.boundingBox()).y<(await mods.boundingBox()).y);
    await page.getByRole('searchbox',{name:'Search mods'}).fill('Harmony');assert.equal(await mods.getByRole('listitem').count(),1);assert.equal(await editions.getByRole('listitem').count(),6);
    await page.getByRole('searchbox',{name:'Search mods'}).fill('');
    await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0)});
    await page.screenshot({path:path.resolve(__dirname,'../docs/screenshots/homepage.png'),fullPage:true});
    for(const width of [375,768,1024,1440]){
      await page.setViewportSize({width,height:1000});
      const before=await players.boundingBox();
      const below=await page.getByRole('heading',{name:'Game & DLC'}).evaluate(node=>node.getBoundingClientRect().top+window.scrollY);
      await players.getByRole('tab',{name:'Players',exact:true}).focus();await page.keyboard.press('ArrowRight');
      await page.waitForFunction(()=>document.querySelectorAll('.rt-homepage-players [data-hour-grid]').length===25);
      assert.equal(await players.locator('[data-hour-grid]').count(),25);assert.equal(await players.locator('[data-chart-date]').count(),1);
      assert.equal((await players.boundingBox()).height,before.height);assert.equal(await page.getByRole('heading',{name:'Game & DLC'}).evaluate(node=>node.getBoundingClientRect().top+window.scrollY),below);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await players.getByRole('tab',{name:'Players',exact:true}).click();
    }
    await players.getByRole('tab',{name:'Online history'}).click();
    await players.getByRole('button',{name:'3 days',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.rt-homepage-players [data-hour-grid]').length===73);
    await players.getByRole('button',{name:'7 days',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.rt-homepage-players [data-hour-grid]').length===169);
    await players.getByRole('button',{name:'24 hours',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.rt-homepage-players [data-hour-grid]').length===25);
    await players.getByText('View hourly data',{exact:true}).click();assert.equal(await players.locator('tbody tr').count(),24);
    await players.getByText('View hourly data',{exact:true}).click();
    await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0)});
    await page.screenshot({path:path.resolve(__dirname,'../../../outputs/homepage-player-history.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('PASS Homepage/login: remember opt-in and autocomplete, all/online/offline counts and names, keyboard history tabs, hourly 24h/3d/7d chart, stable cards, DLC before mods, official links, search and mobile widths.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1)});
