// Capturas del juego real contra bots: node tools/play-shots.mjs <url> <carpeta> [calidad]
import { chromium } from '@playwright/test';
import { fakeLock } from '../tests/e2e/support/fake-lock.js';
const [url, dir, quality = 'medium'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.split('\n')[1]));
p.on('console', (m) => m.type() === 'error' && console.log('[error]', m.text().slice(0, 300)));
await p.addInitScript((q) => localStorage.setItem('maze.settings', JSON.stringify({ quality: q, name: 'Jugador' })), quality);
await p.addInitScript(fakeLock);
const shot = (n) => p.screenshot({ path: `${dir}/${n}.png` });
await p.goto(url); await p.waitForFunction(() => window.__maze, null, { timeout: 60000 }); await p.waitForTimeout(1500); await shot('1-menu');
await p.evaluate(() => { __maze.api.practice('Jugador'); __maze.api.setChar('brann'); }); await p.waitForTimeout(5000); await shot('2-lobby');
await p.evaluate(() => __maze.api.start()); await p.waitForFunction(() => __maze.game?.V); await p.waitForTimeout(2500); await shot('3-buy');
await p.evaluate(() => { __maze.session.match.t = 999; }); await p.waitForFunction(() => __maze.game.V.S.phase === 'live');
await p.evaluate(() => { if (__maze.ui.shopOpen) __maze.ui.toggleShop(false); }); await p.mouse.click(640, 360); await p.waitForTimeout(1500); await shot('4-live');
await p.evaluate(() => { __maze.session.brains.clear(); }); // bots quietos para posar
const pose = (char, z = 7) => p.evaluate(([char, z]) => { const m = __maze.session.match, g = __maze.game, [me, a, b, c] = m.players; me.char = char; me.ult = 200; me.cd = 0; me.fx.protect = 0; me.hp = 100; me.primary = 'reaper'; if (g.gun.id !== 'reaper') g.gun.set('reaper');
  [a, b, c].forEach((o, i) => Object.assign(o, { x: [-1.8, 0.6, 3][i], y: 0, z: -4 - i * 2.5, yaw: Math.PI, vx: 0, vz: 0, hp: 100, primary: ['wasp', 'thunder', 'needle'][i], weapon: ['wasp', 'thunder', 'needle'][i] })); Object.assign(g.body, { x: 0, z, yaw: 0, pitch: 0, vx: 0, vz: 0 }); }, [char, z]);
await pose('brann', 2); await p.waitForTimeout(700); await shot('5-frente');
await p.mouse.down({ button: 'right' }); await p.waitForTimeout(500); await shot('6-mira'); await p.mouse.down(); await p.waitForTimeout(260); await shot('7-disparo'); await p.mouse.up(); await p.mouse.up({ button: 'right' });
for (const [c, k] of [['brann', 'q'], ['brann', 'x'], ['iria', 'q'], ['iria', 'x'], ['kite', 'x'], ['mora', 'x'], ['vesper', 'x']]) {
  await pose(c, 2); await p.waitForTimeout(350); await p.keyboard.press(k); await p.waitForTimeout(550); await shot(`8-${c}-${k}`); await p.evaluate(() => { const m = __maze.session.match; m.ents = []; m.players[0].fx.ghost = 0; });
}
await p.evaluate(() => { const m = __maze.session.match; m.sigils.slice(0, 3).forEach((s) => { s.by = m.players[0].id; s.home = false; }); }); await p.waitForTimeout(900);
await p.evaluate(() => { const g = __maze.game, r = g.world.maze.gates[g.V.S.gate]; Object.assign(g.body, { x: r.x + r.nx * 3, z: r.z + r.nz * 3, yaw: Math.atan2(r.nx, r.nz), pitch: 0.1 }); }); await p.waitForTimeout(1600); await shot('9-puerta');
console.log('fps', await p.evaluate(() => [window.__fps, window.__stats && JSON.stringify(window.__stats)]));
await b.close();
