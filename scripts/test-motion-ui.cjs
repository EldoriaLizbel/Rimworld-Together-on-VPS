const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let authenticated = true;
  let polls = 0;
  const home = { server: { name: 'Together test', host_address: '127.0.0.1', host_port: 25555 },
    status: 'ready', version: '26.10.15.1', players: 1, roster: [{ username: 'demo', online: true }],
    settings: { World: { SeedString: 'test' } }, mods: [], world_initialized: true };
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: { user: authenticated ? { username: 'demo', role: 'superuser' } : null } });
    if (url.pathname.endsWith('/homepage') || url.pathname.endsWith('/overview')) {
      polls++;
      await new Promise(resolve => setTimeout(resolve, 80));
      return route.fulfill({ json: { ...home, heartbeat_at: new Date().toISOString() } });
    }
    if (url.pathname.endsWith('/logs')) return route.fulfill({ json: { logs: [], next: null } });
    if (url.pathname.endsWith('/players')) return route.fulfill({ json: { players: [] } });
    if (url.pathname.endsWith('/config')) return route.fulfill({ json: { snapshot: { settings: home.settings }, editable: {}, staged: { changes: [] } } });
    throw Error(`Unexpected motion test request ${url.pathname}`);
  });
  await page.addInitScript(() => {
    window.motionFrames = [];
    function sample() {
      const box = document.querySelector('[data-motion-root] .rt-panel');
      const component = box?.querySelector('.rt-metrics > div');
      const text = box?.querySelector('h2');
      if (component && text) window.motionFrames.push({
        box: +getComputedStyle(box).opacity,
        component: +getComputedStyle(component).opacity,
        text: +getComputedStyle(text).opacity,
        layout: [box.offsetTop, box.offsetHeight],
      });
      if (window.motionFrames.length < 2000) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const base = process.env.MOTION_TEST_URL || 'http://localhost:3102';
  await page.goto(base);
  await page.getByRole('heading', { name: 'Server mods' }).waitFor();
  await page.waitForTimeout(1600);
  const frames = await page.evaluate(() => window.motionFrames);
  assert(frames.some(f => f.box > .1 && f.component === 0 && f.text === 0), 'Box should reveal first');
  assert(frames.some(f => f.component > .1 && f.text === 0), 'Components should reveal before text');
  assert(frames.some(f => f.text > .1 && f.component > .9), 'Text should reveal after components settle');
  assert.equal(new Set(frames.map(f => f.layout.join(':'))).size, 1, 'Animation must not change layout geometry');
  const residual = () => page.locator('[data-motion-root] [style*="opacity"], [data-motion-root] [style*="transform"], [data-motion-root] [style*="will-change"]').count();
  assert.equal(await residual(), 0, 'Entrance should restore inline styles');
  const countBefore = polls;
  await page.waitForTimeout(5200);
  assert(polls > countBefore, 'Polling fixture did not run');
  assert.equal(await residual(), 0, 'Polling must not replay the entrance');
  await page.getByRole('link', { name: 'Server overview', exact: true }).click();
  await page.waitForTimeout(180);
  await page.getByRole('link', { name: 'Homepage', exact: true }).click();
  await page.waitForTimeout(180);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Chrome dispatches the matchMedia change event on a subsequent rendering turn.
  await page.waitForFunction(() => !document.querySelector('[data-motion-root] [style*="will-change"]'), null, { timeout: 1000 });
  assert.equal(await residual(), 0, 'Changing motion preference should clear active timelines');
  await page.reload();
  await page.getByRole('heading', { name: 'Server mods' }).waitFor();
  assert.equal(await residual(), 0, 'Reduced-motion pages must be immediately visible');
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  authenticated = false;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.getByRole('textbox', { name: 'Username', exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Username', exact: true }).focus();
  assert.equal(await residual(), 0, 'Keyboard focus should immediately reveal the form');
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill('demo');
  assert.equal(await page.getByRole('textbox', { name: 'Username', exact: true }).inputValue(), 'demo');
  assert.deepEqual(errors, []);
  console.log('PASS motion: box → component → text, no layout shifts or polling replay, route cleanup, reduced-motion changes, mobile overflow, immediate keyboard interaction.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
