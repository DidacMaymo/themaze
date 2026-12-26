// Comprueba la web publicada con los relays públicos reales: node tools/live-check.mjs [url]
import { chromium } from '@playwright/test';
import { fakeLock } from '../tests/e2e/support/fake-lock.js';
const url = process.argv[2] || 'https://didacmaymo.github.io/themaze/', t0 = Date.now(), log = (...m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', ...m);
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async () => { const c = await b.newContext({ viewport: { width: 1280, height: 720 } }); await c.addInitScript(fakeLock); const p = await c.newPage(); p.on('pageerror', (e) => log('[pageerror]', e.message)); return p; };
const [h, g] = [await open(), await open()];
await h.goto(url + '?debug'); await h.waitForFunction(() => window.__maze, null, { timeout: 40000 }); log('web cargada');
await h.evaluate(() => { __maze.api.create('Uno'); __maze.api.setChar('iria'); });
const code = await h.evaluate(() => __maze.session.L.code);
await g.goto(url + '?debug&norender#sala=' + code); await g.waitForFunction(() => window.__maze);
await g.evaluate((c) => __maze.api.join(c, 'Dos'), code);
await g.waitForFunction(() => __maze.session?.L, null, { timeout: 26000 }); log('invitado dentro por relays públicos');
await g.evaluate(() => { __maze.api.setChar('nox'); __maze.api.setReady(true); });
await h.waitForFunction(() => __maze.session.L.players.length === 2 && __maze.session.L.players[1].ready);
await h.evaluate(() => { __maze.api.addBot(1); __maze.api.addBot(1); __maze.api.start(); });
await g.waitForFunction(() => __maze.game?.V?.S.players.length === 4, null, { timeout: 20000 }); log('partida en marcha en ambos');
await b.close();
