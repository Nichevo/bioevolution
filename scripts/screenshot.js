// Regenerates the README screenshots in docs/.
// Usage: node scripts/screenshot.js   (needs Playwright: npm i -g playwright && npx playwright install chromium)
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const page_url = 'file://' + path.join(root, 'index.html');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(page_url);

  // the New dish dialog
  await page.click('#bReset');
  await page.waitForTimeout(400);
  const box = await page.locator('#setup > *').first().boundingBox();
  await page.screenshot({ path: path.join(root, 'docs/new-dish.png'), clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } });
  await page.click('#setupCancel');

  // let a few generations evolve at 8x before taking pictures
  for (let i = 0; i < 3; i++) await page.click('#bSpeed');
  await page.waitForTimeout(20000);
  // the dish is dim at night, so carry on until it is day
  await page.waitForFunction(() => document.getElementById('sDay').textContent.trim() === 'day', null, { timeout: 60000 });
  for (let i = 0; i < 3; i++) await page.click('#bSpeed'); // past 8× the speed button goes to ¼× and ½×, then back to 1×
  await page.waitForTimeout(1500);

  // Find creatures by their bright, saturated colours (food bits are pale and rocks are grey, so neither counts),
  // much brighter than what is 14px away on most sides (a vent's glow is bright and saturated too, but smooth).
  // Returns one pixel for each creature, nearest the middle first, and the middle of the busiest 200px patch.
  const findLife = () => page.evaluate(() => {
    const canvas = document.getElementById('world');
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas.getBoundingClientRect();
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const sx = canvas.width / width;
    const found = [], cells = new Map();
    for (let y = 100; y < height - 100; y += 4) for (let x = 400; x < width - 300; x += 4) {
      const i = ((y * sx | 0) * canvas.width + (x * sx | 0)) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r + g + b < 300 || Math.max(r, g, b) - Math.min(r, g, b) < 90) continue;
      const darker = (dx, dy) => { const j = (((y + dy) * sx | 0) * canvas.width + ((x + dx) * sx | 0)) * 4; return d[j] + d[j + 1] + d[j + 2] < r + g + b - 150; };
      if (darker(-14, 0) + darker(14, 0) + darker(0, -14) + darker(0, 14) < 3) continue;
      found.push({ x, y, dist: Math.hypot(x - width / 2, y - height / 2) });
      const k = Math.floor(x / 50) + ',' + Math.floor(y / 50);
      cells.set(k, (cells.get(k) || 0) + 1);
    }
    let busy = null, bn = -1;
    for (let cy = 4; cy < height / 50 - 4; cy++) for (let cx = 10; cx < (width - 300) / 50 - 2; cx++) {
      let n = 0;
      for (let j = -2; j < 2; j++) for (let k = -2; k < 2; k++) n += cells.get((cx + k) + ',' + (cy + j)) || 0;
      if (n > bn) { bn = n; busy = { x: cx * 50, y: cy * 50 }; }
    }
    const near = [];
    for (const f of found.sort((a, b) => a.dist - b.dist)) if (near.length < 20 && near.every(n => Math.hypot(n.x - f.x, n.y - f.y) > 40)) near.push(f);
    return { near, busy };
  });
  // hover the creature nearest the middle whose inspector card stays clear of the panels
  const { near } = await findLife();
  for (const spot of near) {
    await page.mouse.move(spot.x, spot.y);
    await page.waitForTimeout(400);
    if (await page.evaluate(() => {
      const box = id => document.getElementById(id).getBoundingClientRect(), card = box('inspect');
      return card.width > 0 && ['panel', 'species'].map(box).every(b => card.left > b.right || card.right < b.left || card.top > b.bottom || card.bottom < b.top);
    })) break;
  }
  await page.screenshot({ path: path.join(root, 'docs/screenshot.png') });

  // close-up of the creatures without the panels
  await page.mouse.move(5, 845);
  await page.evaluate(() => { for (const id of ['collapse', 'collapse2', 'bTrails']) document.getElementById(id).click(); });
  await page.waitForTimeout(400);
  const { busy } = await findLife();
  const at = busy || { x: 700, y: 425 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, -700); // zoom in about 3x on the busiest part of the dish
  await page.waitForTimeout(600);
  const cx = Math.min(Math.max(at.x - 250, 0), 900), cy = Math.min(Math.max(at.y - 200, 0), 450);
  // the pointer may be on a creature, whose card would cover the others
  await page.screenshot({ path: path.join(root, 'docs/closeup.png'), clip: { x: cx, y: cy, width: 500, height: 400 }, style: '#inspect { visibility: hidden; }' });
  await page.click('#zReset');

  // graphs drawer and a species page
  await page.evaluate(() => { for (const id of ['collapse', 'bTrails']) document.getElementById(id).click(); });
  await page.click('#bGraphs');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(root, 'docs/graphs.png') });
  await page.click('[data-tab=happen]');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(root, 'docs/happenings.png') });
  await page.click('[data-tab=genes]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(root, 'docs/genes.png') });
  await page.click('[data-tab=species]');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(root, 'docs/groups.png') });
  await page.click('.sprow');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(root, 'docs/species.png') });
  // its family tree, across the whole dish
  await page.click('[data-tree=dish]');
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    // scroll the tree to the top of the drawer, just below its sticky header
    const t = document.querySelector('section.tree');
    t.scrollIntoView();
    let p = t.parentElement;
    while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement;
    if (p) p.scrollTop -= 70;
  });
  await page.waitForTimeout(300);
  const tb = await (await page.$('section.tree')).boundingBox();
  await page.screenshot({ path: path.join(root, 'docs/tree.png'), clip: { x: tb.x - 8, y: Math.max(0, tb.y - 8), width: tb.width + 16, height: Math.min(tb.height + 16, 850 - Math.max(0, tb.y - 8)) } });
  // what it inherited, down its line of descent: open one of its offspring so there is a line to show
  // clicked in the page: the drawer re-renders now and then, which can detach an element handle
  await page.evaluate(() => { const k = document.querySelector('#dLineage div:last-child [data-sp]'); if (k) k.click(); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const t = document.getElementById('dInherit').parentElement;
    t.scrollIntoView();
    let p = t.parentElement;
    while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement;
    if (p) p.scrollTop -= 70;
  });
  await page.waitForTimeout(300);
  const ib = await (await page.$('#dInherit')).evaluateHandle(e => e.parentElement).then(h => h.asElement().boundingBox());
  await page.screenshot({ path: path.join(root, 'docs/inherited.png'), clip: { x: ib.x - 8, y: Math.max(0, ib.y - 8), width: ib.width + 16, height: Math.min(ib.height + 16, 850 - Math.max(0, ib.y - 8)) } });
  await page.click('[data-act=close]');
  // the balance controls
  await page.evaluate(() => { if (document.getElementById('panel').classList.contains('min')) document.getElementById('collapse').click(); document.getElementById('balance').open = true; });
  await page.waitForTimeout(400);
  const pb = await (await page.$('#balance')).boundingBox();
  const top = pb.y - 120;
  await page.screenshot({ path: path.join(root, 'docs/balance.png'), clip: { x: pb.x - 12, y: top, width: pb.width + 24, height: pb.y + pb.height + 12 - top } });

  // story mode, then the "ways of life" view
  await page.click('#bStory');
  await page.waitForTimeout(7000);
  await page.screenshot({ path: path.join(root, 'docs/story.png') });
  await page.click('#storyStop');
  await page.click('#zReset');
  await page.click('#bView'); await page.click('#bView');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(root, 'docs/roles.png') });
  // the zones view with the Zones tab open
  await page.click('#bView');
  await page.click('#bGraphs');
  await page.click('[data-tab=zones]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(root, 'docs/zones.png') });
  await page.click('#drawer [data-act=close]');
  await page.click('#bView');

  // phone layout
  await page.setViewportSize({ width: 390, height: 800 });
  await page.reload();
  await page.waitForTimeout(3000);
  // the reload offers to resume the dish autosaved above; a first-time visitor wouldn't see that card
  if (await page.isVisible('#resumeNo')) await page.click('#resumeNo');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(root, 'docs/phone.png') });

  await browser.close();
  if (errors.length) { console.error('Page errors:', errors); process.exit(1); }
  console.log('Wrote docs/screenshot.png, new-dish.png, closeup.png, graphs.png, groups.png, species.png, tree.png, inherited.png, balance.png, happenings.png, genes.png, story.png, roles.png, zones.png, phone.png');
})();
