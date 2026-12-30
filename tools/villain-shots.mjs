// Retratos de los villanos y arte del menú: node tools/villain-shots.mjs <url> <carpeta>
import { chromium } from '@playwright/test';
import { fakeLock } from '../tests/e2e/support/fake-lock.js';
const [url, dir] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1100, height: 760 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.split('\n').slice(1, 3).join(' ')));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 400)));
await p.addInitScript(() => localStorage.setItem('maze.settings', JSON.stringify({ quality: 'high', name: 'Jugador', music: 0, master: 0 })));
await p.addInitScript(fakeLock);
const wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 84 });
async function start(game) {
  await p.goto(url); await p.waitForFunction(() => window.__maze, null, { timeout: 60000 });
  await p.evaluate((g) => { __maze.api.practice('Jugador'); __maze.api.setGame(g); __maze.api.setChar('kite'); __maze.api.setReady(true); __maze.api.start(); }, game);
  await p.waitForFunction(() => __maze.game?.V); await p.evaluate(() => { __maze.session.match.t = 999; }); await p.waitForFunction(() => __maze.game.V.S.phase === 'live');
  await p.evaluate(() => { const m = __maze.session.match, R = __maze.render; __maze.session.brains.clear(); document.getElementById('ui').style.opacity = 0; R.viewmodel.root ? R.viewmodel.root.visible = false : 0; R.vmScene.visible = false;
    m.mobs?.list.forEach((o) => { o.on = false; o.wait = 1e9; }); if (m.mobs) { m.mobs.next = 1e9; m.mobs.step = (o, dt) => { o.t += dt; }; }
    window.pose = (id, type, x, z, yaw, st = 0) => { const o = m.mobs.list.find((q) => q.id === id); m.mobs.appear(o, { x, z }, type); Object.assign(o, { yaw, st, t: 0 }); };
    window.clear = () => m.mobs.list.forEach((o) => { o.on = false; });
    const f = R.frame.bind(R); R.frame = (V) => { if (V && window.cam) V = { ...V, cam: { ...V.cam, roll: 0, ...window.cam } }; f(V); }; });
}
await start('maze');
const L = await p.evaluate(() => { const l = __maze.game.world.maze.lairs[1]; Object.assign(__maze.game.body, { x: l.x + 5, z: l.z + 6 }); return { x: l.x, z: l.z }; });
for (const [k, d, y, st] of [['goblin', 2.6, 1, 0], ['hound', 3, 1, 4], ['amphora', 2.6, 1, 2], ['shade', 3.4, 1.6, 0], ['gorgon', 3.6, 1.7, 4], ['cyclops', 5, 1.8, 4], ['boss', 5.4, 1.9, 0]]) {
  await p.evaluate(([k, d, y, st, L]) => { clear(); pose(k === 'boss' ? 'b1' : 'g0', k, L.x, L.z, Math.PI + 0.45, st); window.cam = { x: L.x, y, z: L.z + d, yaw: 0, pitch: -0.12, fov: 80 }; }, [k, d, y, st, L]); await wait(900); await shot('v-' + k);
}
// Portada del Super Maze: la jauría entera
await p.evaluate((L) => { clear(); const P = Math.PI; pose('b1', 'boss', L.x + 0.3, L.z - 3, P, 0); pose('g0', 'cyclops', L.x - 3.4, L.z - 3, P - 0.35, 0); pose('g1', 'gorgon', L.x + 2.7, L.z - 1.6, P + 0.4, 0); pose('g2', 'hound', L.x - 1.7, L.z + 0.5, P - 0.2, 0); pose('g3', 'goblin', L.x + 0.9, L.z + 0.9, P + 0.1, 0); pose('g4', 'goblin', L.x - 3.2, L.z + 0.2, P - 0.4, 0); pose('g5', 'amphora', L.x + 2.4, L.z + 0.8, P + 0.3, 0); pose('g6', 'shade', L.x - 1.4, L.z - 1.6, P - 0.1, 0);
  window.cam = { x: L.x, y: 1.25, z: L.z + 4.6, yaw: 0, pitch: 0.07, fov: 88 }; }, L); await wait(1100); await shot('art-maze');
if (process.argv[4] !== 'solo-maze') {
  await start('classic'); await p.evaluate(() => { Object.assign(__maze.game.body, { x: 0, z: 14 }); window.cam = { x: 2.6, y: 2.3, z: 8.6, yaw: 0.3, pitch: 0.17, fov: 84 }; }); await wait(1500); await shot('art-classic');
}
await b.close();
