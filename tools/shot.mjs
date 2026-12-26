// Captura con GPU: node tools/shot.mjs <url> <salida.png> [espera ms] [ancho] [alto]
// Imprime errores de consola. Si la página define window.__fps, también lo imprime.
import { chromium } from '@playwright/test';
const [url, out, wait = 2500, w = 1280, h = 720] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[' + m.type() + ']', m.text().slice(0, 400)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n')[1] || ''));
await page.goto(url);
await page.waitForTimeout(+wait);
await page.screenshot({ path: out });
console.log('ok', out, 'fps', await page.evaluate(() => window.__fps ?? null));
await browser.close();
