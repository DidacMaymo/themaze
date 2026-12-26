// Galería de estados de la interfaz: dev/ui.html?s=<estado>[&char=nox][&play=1]
import { makeFake } from './fake.js';
import { createUI } from '../src/ui/index.js';
import { CHAR_IDS, TEAM_COLORS, WALL_H } from '../src/core/config.js';

const q = new URLSearchParams(location.search), s = q.get('s') || 'menu';
const log = (n) => (...a) => { (window.__calls ||= []).push([n, ...a]); };
const api = new Proxy({}, { get: (_, k) => (k === 'settings' ? { name: 'Didac', ...(q.get('norot') ? { minimapRotate: false } : {}) } : k === 'onShop' ? undefined : log(k)) });
const ui = createUI(document.getElementById('ui'), api);
window.ui = ui;

const teams = s.startsWith('teams') || s === 'endteams';
const chars = q.get('char') ? [q.get('char'), ...CHAR_IDS.filter((c) => c !== q.get('char'))].slice(0, 4) : ['vesper', 'iria', 'brann', 'nox'];
const phase = ['buy', 'shop'].includes(s);
const fake = makeFake({ seed: +(q.get('seed') || 7), mode: teams ? 'teams' : 'ffa', live: !phase, chars });
const M = fake.match, P = M.players, me = P[0], give = (p, n) => M.sigils.filter((x) => !x.by).slice(0, n).forEach((x) => { x.by = p.id; x.home = false; });

// --- fondo: trazador de rayos mínimo para comprobar que los marcadores caen donde deben ---
const cv = document.getElementById('game'), g = cv.getContext('2d');
function backdrop(V) {
  const W = cv.width = innerWidth / 2 | 0, H = cv.height = innerHeight / 2 | 0, c = V.cam, f = H / 2 / (Math.tan(c.fov * Math.PI / 360) * 0.75), hz = H / 2 + Math.tan(c.pitch) * f, k = q.get('bright') ? 2.2 : 1;
  g.fillStyle = q.get('bright') ? '#8f9bb0' : '#141a26'; g.fillRect(0, 0, W, hz); g.fillStyle = q.get('bright') ? '#8a7f6d' : '#231e18'; g.fillRect(0, hz, W, H);
  for (let x = 0; x < W; x += 2) {
    const a = c.yaw - Math.atan((x - W / 2) / f), r = V.world.raycast({ x: c.x, y: 1.6, z: c.z }, { x: -Math.sin(a), y: 0, z: -Math.cos(a) }, 80), z = r.t * Math.cos(a - c.yaw), l = Math.max(0.2, 1 - r.t / 40) * (r.nx ? 0.8 : 1) * k;
    const px = c.x - Math.sin(a) * r.t, pz = c.z - Math.cos(a) * r.t, t = TEAM_COLORS[pz < 0 ? (px < 0 ? 0 : 1) : px < 0 ? 3 : 2], [R, G, B] = [1, 3, 5].map((i) => (60 + parseInt(t.slice(i, i + 2), 16) * 0.13) * l);
    const y0 = hz - (WALL_H - c.y) / z * f, y1 = hz + c.y / z * f; g.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`; g.fillRect(x, y0, 2, y1 - y0);
  }
}

const after = [];
const ev = (e) => after.push(e);
const lobbyL = (host) => ({ code: 'KR4T', hostId: host ? 'a' : 'b', mode: s === 'lobbyteams' ? 'teams' : 'ffa', wins: 3, players: [
  { id: 'a', name: 'Didac', char: s === 'lobbynew' ? null : 'nox', team: 0, ready: false, bot: false }, { id: 'b', name: 'Laia', char: 'iria', team: 0, ready: true, bot: false },
  ...(s === 'lobbynew' ? [] : [{ id: 'c', name: 'Ariadna_bot', char: 'brann', team: 1, ready: true, bot: true, skill: 2 }])] });

const states = {
  menu: () => ui.menu({}), join: () => ui.menu({ code: 'KR4T' }), error: () => ui.menu({ error: 'No existe ninguna sala con ese código.' }), busy: () => ui.menu({ code: 'KR4T', busy: 'Buscando la sala…' }),
  how: () => { ui.menu({}); document.querySelectorAll('.menu-nav .link')[0].click(); }, settings: () => { ui.menu({}); document.querySelectorAll('.menu-nav .link')[1].click(); },
  lobby: () => ui.lobby(lobbyL(true), 'a'), lobbynew: () => ui.lobby(lobbyL(true), 'a'), lobbyteams: () => ui.lobby(lobbyL(true), 'a'), lobbyguest: () => ui.lobby(lobbyL(false), 'a'),
};
const game = {
  hud: () => { give(me, 1); give(P[1], 1); me.hp = 74; me.armor = 25; me.cd = 9; me.ult = 60; me.primary = me.weapon = 'reaper'; me.items.medkit = 1; me.items.nade = 2; P[1].wins = 2; P[0].wins = 1; me.money = 2350;
    ev({ t: 'kill', id: 'p2', by: 'p1', w: 'needle', head: true, drop: 0, x: P[2].x, z: P[2].z }); ev({ t: 'kill', id: 'p3', by: 'p0', w: 'reaper', head: false, drop: 2, x: me.x + 6, z: me.z + 4 }); ev({ t: 'hit', id: 'p0', by: 'p2', dmg: 26 }); ev({ t: 'sigil', id: 'p0', s: 1, n: 1 }); },
  teamshud: () => { give(me, 1); give(P[1], 2); }, buy: () => {}, shop: () => { me.money = 2900; me.primary = 'wasp'; me.items.nade = 1; me.armor = 25; },
  marked: () => { give(me, 3); me.ult = 999; }, enemy: () => { give(P[1], 3); me.hp = 28; me.rev[1] = 2; }, 
  extract: () => { give(me, 3); fake.step(0.05); const t = M.world.maze.gates[M.gate]; me.x = t.x; me.z = t.z; me.extract = 0.45; }, contested: () => { game.extract(); P[2].x = me.x + 3; P[2].z = me.z; },
  dead: () => { M.damage(me, 500, P[1], 'reaper', true); fake.local.spectating = 'p1'; }, scope: () => { me.primary = me.weapon = 'needle'; Object.assign(fake.local, { ads: 1, gun: { id: 'needle', ammo: 1, mag: 4, reloading: 0, reload: 2.8 } }); },
  status: () => { me.fx.blind = 5; me.fx.root = 1.2; me.fx.invis = 1; me.heal = 1; me.hp = 40; me.items.medkit = 1; fake.local.gun = { id: 'pulse', ammo: 2, mag: 12, reloading: 0.6, reload: 1.3 }; },
  warn: () => { M.shiftIn = 4.2; }, collapse: () => { M.t = 209.98; }, map: () => { me.items.map = true; give(P[1], 3); M.ents.push({ id: 'z', kind: 'miasma', owner: 'p3', x: 10, y: 0, z: 10, r: 8, ttl: 9 }); ui.bigMap(true); }, full: () => { me.items.map = true; },
  score: () => { give(P[1], 2); P[1].wins = 2; P.forEach((p, i) => Object.assign(p.stats, { k: 7 - i, d: 2 + i, dmg: 940 - i * 170, sig: 5 - i, esc: i === 1 ? 2 : 0 })); }, pause: () => {}, roundend: () => { me.wins = 1; M.endRound(P[1], 'escape'); },
};
const fin = () => { P.forEach((p, i) => { Object.assign(p.stats, { k: 9 - i * 2, d: 2 + i, dmg: 1640 - i * 270, sig: 5 + i, esc: [3, 2, 1, 0][i] }); p.wins = teams ? [3, 3, 1, 1][i] : [3, 2, 1, 0][i]; }); M.lastWinner = s === 'endlose' ? 'p1' : 'p0'; M.phase = 'matchEnd'; ui.game(); ui.end(fake.step(0)); };

if (states[s]) { states[s](); addEventListener('resize', () => {}); const V = fake.step(0.016); V.cam = { x: 0, y: 1.62, z: -12, yaw: 0.35, pitch: 0.05, fov: 90 }; backdrop(V); }
else if (s.startsWith('end')) fin();
else {
  ui.game(); fake.onEvent = (e, V) => ui.event(e, V);
  if (!phase) { const c = M.world.maze.shrines[0]; me.x = c.x; me.z = c.z + 3; me.yaw = 0.6; P[2].x = 0; P[2].z = 4; fake.cam = null; }
  game[s]?.();
  let last = performance.now(), n = 0, sum = 0, peak = 0, frames = 0, t0 = last;
  const loop = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (q.get('play')) { me.yaw += dt * 0.5; }
    const V = fake.step(dt); V.cam.fov = 90;
    backdrop(V);
    while (after.length) ui.event(after.shift(), V);
    const a = performance.now(); ui.update(V); const d = performance.now() - a;
    if (++frames > 30) { sum += d; n++; peak = Math.max(peak, d); }
    if (frames === 3) { if (s === 'shop') ui.toggleShop(true); if (s === 'score') ui.scoreboard(true); if (s === 'pause') ui.pause(true); }
    if (n) window.__fps = `${(frames / ((t - t0) / 1000)).toFixed(0)} · hud ${(sum / n).toFixed(3)} ms, pico ${peak.toFixed(2)}`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
