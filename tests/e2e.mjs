// Browser tests: the real page in Chromium, Firefox and WebKit.
// 1. Drop a DWG, see the honest report, download the DXF.
// 2. A file that is not a DWG is refused plainly.
// 3. Hand-off B: another app sends a DWG and gets the DXF back.
// 4. Hand-off A: "Open in V CAD" gives the DXF to the app it opens.
// 5. A page that is not on the allowed list gets nothing.
import { chromium, firefox, webkit } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const site = path.join(root, 'site');
if (!fs.existsSync(path.join(site, 'index.html'))) { console.error('Run "npm run build" first.'); process.exit(1); }
// The partner page also serves the test drawing.
const partnerDir = path.join(root, 'test-output', 'partner');
fs.mkdirSync(partnerDir, { recursive: true });
fs.copyFileSync(path.join(root, 'tests/partner/index.html'), path.join(partnerDir, 'index.html'));
fs.copyFileSync(path.join(root, 'tests/fixtures/example_2018.dwg'), path.join(partnerDir, 'plan.dwg'));

const s1 = await serve(site, 4310);
const s2 = await serve(partnerDir, 4311);
const CONV = 'http://127.0.0.1:4310/';
const PARTNER = 'http://localhost:4311/';
const STRANGER = 'http://127.0.0.2:4311/'; // another address: must not be answered unless allowed
const fixture = path.join(root, 'tests/fixtures/example_2018.dwg');
const testConfig = fs.readFileSync(path.join(site, 'config.js'), 'utf8')
  .replace(/export const VCAD_URL = .*/, `export const VCAD_URL = '${PARTNER}';`);

const want = (process.argv[2] || 'chromium,firefox,webkit').split(',');
const engines = { chromium, firefox, webkit };
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) failed++; };

for (const name of want) {
  const browser = await engines[name].launch();
  const ctx = await browser.newContext({ acceptDownloads: true });
  await ctx.route('**/127.0.0.1:4310/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: testConfig }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(CONV);
    // 1. convert
    await page.setInputFiles('#picker', fixture);
    await page.locator('.job:not(.busy)').first().waitFor({ timeout: 60000 });
    const job = page.locator('.job').last(); // the first file stays at the bottom as new ones are added on top
    const status = await job.locator('.status').innerText();
    check(/all 226 drawing objects written/.test(status), `${name}: report says all 226 drawing objects written ("${status}")`);
    const details = await job.locator('.details').innerText();
    check(/AutoCAD 2018 drawing \(AC1032\)/.test(details) && /Saved as DXF in the AutoCAD 2018 format/.test(details), `${name}: version named`);
    check(/5 non-drawing items/.test(details), `${name}: unreadable add-on items are reported, not hidden`);
    const [dl] = await Promise.all([page.waitForEvent('download'), job.getByText('Download DXF').click()]);
    const text = fs.readFileSync(await dl.path(), 'latin1');
    check(dl.suggestedFilename() === 'example_2018.dxf', `${name}: file name ${dl.suggestedFilename()}`);
    check(/\$ACADVER\r?\n\s*1\r?\nAC1032/.test(text) && /\n\s*0\r?\nEOF\s*$/.test(text), `${name}: downloaded DXF is complete`);

    // 2. not a DWG
    await page.setInputFiles('#picker', { name: 'photo.dwg', mimeType: 'application/octet-stream', buffer: Buffer.from('not a drawing') });
    await page.locator('.job.failed').first().waitFor({ timeout: 30000 });
    check(/not a DWG file/.test(await page.locator('.job.failed .details').first().innerText()), `${name}: a non-DWG is refused plainly`);

    // 4. hand-off A: Open in V CAD (V CAD replaced by the test partner page)
    const [popupA] = await Promise.all([page.waitForEvent('popup'), job.getByText('Open in V CAD').click()]);
    await popupA.waitForFunction(() => window.got !== null, null, { timeout: 30000 });
    const got = await popupA.evaluate(() => window.got);
    check(got.name === 'example_2018.dxf' && got.bytes === text.length, `${name}: "Open in V CAD" hands over the whole DXF (${got.bytes} bytes)`);
    check(/Opened in V CAD/.test(await job.innerText()), `${name}: button says it opened`);
    await popupA.close();

    // 3. hand-off B: another app sends the DWG
    const partner = await ctx.newPage();
    await partner.goto(PARTNER);
    const [conv] = await Promise.all([ctx.waitForEvent('page'), partner.evaluate((c) => window.sendDwg(c, 'plan.dwg'), CONV)]);
    await partner.waitForFunction(() => window.results.length > 0, null, { timeout: 60000 });
    const res = (await partner.evaluate(() => window.results))[0];
    check(res.type === 'dwg-to-dxf:result' && res.id === 7 && res.name === 'plan.dxf' && res.report.entitiesInDxf === 226, `${name}: another app gets the DXF back with its report`);
    check(/Opened from Test app/.test(await conv.locator('#partner').innerText()), `${name}: converter says who opened it`);
    await conv.close();

    // 5. a page that is not allowed gets nothing
    const stranger = await ctx.newPage();
    await ctx.route('**/127.0.0.2:4311/**', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(partnerDir, 'index.html')) }));
    await ctx.route('**/127.0.0.2:4311/plan.dwg', (r) => r.fulfill({ body: fs.readFileSync(fixture) }));
    await stranger.goto(STRANGER);
    const [conv2] = await Promise.all([ctx.waitForEvent('page'), stranger.evaluate((c) => window.sendDwg(c, 'plan.dwg'), CONV)]);
    await conv2.waitForLoadState('load');
    await stranger.waitForTimeout(3000);
    check((await stranger.evaluate(() => window.results.length)) === 0, `${name}: a page not on the allowed list gets nothing`);
    check(await conv2.locator('#partner').isHidden(), `${name}: converter ignores the unknown page`);
    check(errors.length === 0, `${name}: no page errors ${errors.join(' | ')}`);
  } catch (e) {
    check(false, `${name}: ${e.message}`);
  }
  await browser.close();
}
s1.close(); s2.close();
console.log(failed ? `${failed} check(s) failed` : 'All browser checks passed');
process.exit(failed ? 1 : 0);
