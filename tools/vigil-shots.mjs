// Capturas de La Vigilia, para revisar el mundo y hacer la portada: node tools/vigil-shots.mjs <url> <carpeta> [portada]
import { chromium } from '@playwright/test';
import { fakeLock } from '../tests/e2e/support/fake-lock.js';
const [url, dir, only] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1100, height: 760 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.split('\n').slice(1, 4).join(' ')));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 400)));
await p.addInitScript(() => localStorage.setItem('maze.settings', JSON.stringify({ quality: 'high', name: 'Jugador', music: 0, master: 0 })));
await p.addInitScript(fakeLock);
const wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 84 });
await p.goto(url); await p.waitForFunction(() => window.__maze, null, { timeout: 60000 });
if (!only) { await wait(800); await p.click('.mode.vigil'); await wait(700); await shot('menu'); }
await p.evaluate(() => { __maze.api.create('Jugador', 'vigil'); __maze.api.setChar('kite'); __maze.api.setReady(true); });
if (!only) { await wait(700); await shot('sala'); }
await p.evaluate(() => __maze.api.start());
await p.waitForFunction(() => __maze.game?.V, null, { timeout: 30000 }); await wait(1200);
if (!only) await shot('inicio');
await p.evaluate(() => { __maze.session.match.t = 999; }); await p.waitForFunction(() => __maze.game.V.S.phase === 'live');
await p.evaluate(() => {
  const m = __maze.session.match, R = __maze.render, H = m.mobs, W = m.watch; H.next = 1e9; H.resting = true; H.step = (o, dt) => { o.t += dt; }; m.players[0].fx.protect = 1e9; m.players[0].money = 9000;
  window.pose = (i, type, x, z, yaw, st = 0, crack) => { const o = H.list[i]; H.appear(o, { x, z }, type); Object.assign(o, { yaw, st, t: 0, crack: crack ? m.world.maze.cracks[crack] : null }); };
  window.clear = () => H.list.forEach((o) => { o.on = false; });
  window.open = (n) => { for (let i = 0; i < 8; i++) W.doors[i] = n; m.world.setDoors(W.doors); };
  window.me = (x, z, yaw, pitch = 0) => Object.assign(__maze.game.body, { x, z, y: 0, vx: 0, vz: 0, yaw, pitch });
  window.at = (kind, item, far = 2) => { const Z = m.world.maze, s = kind === 'urn' ? Z.plinths[W.urn.at] : Z.stations.find((q) => q.kind === kind && (!item || q.item === item)); me(s.x + s.nx * far, s.z + s.nz * far, Math.atan2(s.nx, s.nz)); };
  const f = R.frame.bind(R); R.frame = (V) => { if (V && window.cam) V = { ...V, cam: { ...V.cam, roll: 0, ...window.cam } }; f(V); };
});
if (!only) {
  const go = async (n, fn, ms = 900) => { await p.evaluate(fn); await wait(ms); await shot(n); };
  await go('umbral', () => { window.cam = { x: 0, y: 2.2, z: 19, yaw: 0, pitch: 0.02, fov: 90 }; });
  await go('grieta', () => { window.cam = null; const c = __maze.game.world.maze.cracks[1]; me(c.x + c.nx * 3.2, c.z + c.nz * 3.2, Math.atan2(c.nx, c.nz)); __maze.session.match.watch.cracks[1] = 2; pose(0, 'lost', c.out.x, c.out.z, Math.atan2(-c.nx, -c.nz), 8, 1); pose(1, 'lost', c.out.x + 1.4, c.out.z + 1.6, 0.2, 7, 1); });
  await go('sello', () => { clear(); const d = __maze.game.world.maze.doors[2]; me(d.x, d.z + 2.3, 0); });
  await go('muro', () => { open(1); at('wall', 'thunder'); }, 1500);
  await go('altar-apagado', () => at('altar', 'lion', 2));
  await go('llama', () => { at('flame', null, 2); });
  await go('altar', () => { __maze.session.match.watch.flame = true; at('altar', 'hermes', 2); }, 1800);
  await go('llama-viva', () => { at('flame', null, 4); }, 1200);
  await go('forja', () => { const q = __maze.session.match.players[0]; q.primary = 'keraunos'; at('forge', null, 2); __maze.game.switchTo('keraunos'); }, 1500);
  await go('urna', () => at('urn', null, 2));
  await go('urna-gira', () => __maze.session.match.watch.use(__maze.session.match.players[0]), 1800);
  await go('urna-arma', () => { }, 1900);
  await go('don', () => { __maze.session.match.watch.drops.push({ id: 'pz', k: 'fury', x: 0, z: 3, t: 20 }, { id: 'py', k: 'gold', x: 1.6, z: 3, t: 20 }); me(0.6, 6.4, 0, -0.08); });
  for (const [k, st] of [['perdido', 1], ['perdido-golpe', 2], ['perdido-sale', 10]]) { await p.evaluate(([st]) => { clear(); __maze.session.match.watch.drops.length = 0; pose(0, 'lost', 0, 3, Math.PI + 0.3, st); window.cam = { x: 0, y: 1.5, z: 5.3, yaw: 0, pitch: -0.12, fov: 80 }; }, [st]); await wait(st === 10 ? 700 : 900); await shot(k); }
  await go('caido', () => { window.cam = null; clear(); const m = __maze.session.match, q = m.players[0]; q.perks = ['lion', 'hermes']; q.fx.protect = 0; m.watch.fall(q, 'lost'); q.selfUp = 3.4; me(0, 9, 0); pose(2, 'lost', 0.6, 5, Math.PI, 1); }, 1500);
  await go('mapa', () => { __maze.ui.bigMap(true); }, 600);
  await p.evaluate(() => { __maze.ui.bigMap(false); __maze.session.match.watch.fall(__maze.session.match.players[0], 'lost'); }); await wait(1600); await shot('final'); await wait(9000); await shot('resultados');
}
if (only) {
  await p.evaluate(() => { document.getElementById('ui').style.opacity = 0; __maze.render.vmScene.visible = false; open(1); const W = __maze.session.match.watch, P = Math.PI; W.flame = true; W.cracks.fill(1); me(12, 14, 0);
    const Z = __maze.game.world.maze, c = Z.cracks[1]; window.cam = { x: c.x - 1.2, y: 1.45, z: c.z - 6.2, yaw: P + 0.1, pitch: 0.06, fov: 86 };
    pose(0, 'lost', c.x - 1.6, c.z - 3.4, 0.2, 2); pose(1, 'lost', c.x - 0.1, c.z - 2.2, -0.2, 1); pose(2, 'lost', c.x + 1.6, c.z - 3.7, -0.4, 1); pose(3, 'lost', c.out.x, c.out.z, 0, 8, 1); pose(4, 'lost', c.x - 3.4, c.z - 2, 0.5, 1); pose(5, 'lost', c.x + 3, c.z - 1.6, -0.5, 1); });
  await wait(1300); await shot('art-vigil');
}
await b.close();
