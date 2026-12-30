// Minimapa con niebla. El plano fijo se guarda en una capa y solo se rehace si cambia algo.
import { CELL, WALL_T, RULES, TEAM_COLORS } from '../core/config.js';
import { SHIFT_A, DIRS, GRID, isClosed } from '../core/maze.js';
import { knows, playerColor } from '../core/view.js';
import { PATHS } from './icons.js';
import { VIGIL } from '../core/config.js';

const CELLPX = 26, PAD = 8, K = CELLPX / CELL; // capa: px por metro
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const VIEW = 23; // metros del centro al borde

export function createMinimap(canvas, big) {
  const layer = document.createElement('canvas'), lg = layer.getContext('2d');
  let { N, HALF, EDGE_COUNT, idx, inGrid, edgeInfo, edgeBetween, worldToCell } = GRID, LAYER = 0;
  const quad = (x, y) => (y < N / 2 ? (x < N / 2 ? 0 : 1) : (x < N / 2 ? 3 : 2));
  let world = null, seen = null, dirty = true, sig = '', cell = -1, look = 0, acc = 1, marks = [], full = false;
  const known = new Map(), decoys = new Map(), beasts = new Set();

  function reset(w) {
    world = w; ({ N, HALF, EDGE_COUNT, idx, inGrid, edgeInfo, edgeBetween, worldToCell } = w.g);
    LAYER = N * CELLPX + PAD * 2; layer.width = layer.height = LAYER; seen = new Uint8Array(N * N); beasts.clear(); known.clear(); decoys.clear(); marks = []; dirty = true; cell = -1; full = false;
    w.maze.room.forEach((r, i) => { if (r && (w.maze.game === 'vigil' ? r !== '.' : w.maze.game !== 'maze' || r === 'heart')) seen[i] = 1; }); // en el Super Maze solo se conoce el Claro
  }
  /** Descubre lo que se ve en línea recta por los pasillos y un paso a cada lado. */
  function discover(me) {
    const [cx, cy] = worldToCell(me.x, me.z);
    const reveal = (x, y) => { const i = idx(x, y); if (!seen[i]) { seen[i] = 1; dirty = true; } };
    const open = (x, y, dx, dy) => inGrid(x + dx, y + dy) && !isClosed(world.maze.edges[edgeBetween(x, y, x + dx, y + dy)], world.shift);
    reveal(cx, cy);
    for (const [dx, dy] of DIRS) {
      let x = cx, y = cy;
      for (let n = 0; n < 9 && open(x, y, dx, dy); n++) {
        x += dx; y += dy; reveal(x, y);
        if (n < 2) for (const [sx, sy] of DIRS) if (sx !== dx && sx !== -dx && open(x, y, sx, sy)) reveal(x + sx, y + sy);
      }
    }
  }
  function redraw(blink) {
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, LAYER, LAYER); lg.translate(PAD, PAD);
    const { room, edges } = world.maze, vis = (x, y) => inGrid(x, y) && (full || seen[idx(x, y)]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const r = room[idx(x, y)], c = r?.startsWith('lair') ? '#ff4a2a' : TEAM_COLORS[quad(x, y)];
      if (!vis(x, y)) { lg.fillStyle = rgba(TEAM_COLORS[quad(x, y)], 0.05); lg.fillRect(x * CELLPX, y * CELLPX, CELLPX, CELLPX); continue; }
      lg.fillStyle = '#2f2922'; lg.fillRect(x * CELLPX, y * CELLPX, CELLPX, CELLPX);
      lg.fillStyle = r === 'heart' || (r && world.maze.game === 'maze' && r[0] === 'g') ? 'rgba(226,176,74,.30)' : rgba(c, r ? (r[0] === 'g' ? 0.18 : 0.42) : 0.13);
      lg.fillRect(x * CELLPX, y * CELLPX, CELLPX, CELLPX);
    }
    if (world.zones) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!world.zones.has(room[idx(x, y)])) { lg.fillStyle = 'rgba(12,10,8,.72)'; lg.fillRect(x * CELLPX, y * CELLPX, CELLPX, CELLPX); } // aún sellado
    const walls = new Path2D(), moving = new Path2D(), gone = new Path2D(), now = world.shift, next = blink ? now + 1 : now;
    for (let e = 0; e < EDGE_COUNT; e++) {
      const { dir, x, y } = edgeInfo(e);
      if (x >= N + dir || y >= N + 1 - dir) continue;
      const a = vis(x, y), b = dir ? vis(x - 1, y) : vis(x, y - 1), rim = dir ? x === 0 || x === N : y === 0 || y === N;
      if (!a && !b && !rim) continue;
      const st = edges[e], shifter = st >= SHIFT_A;
      const path = isClosed(st, next) ? (shifter ? moving : walls) : shifter ? gone : null;
      if (!path) continue;
      path.moveTo(x * CELLPX, y * CELLPX); path.lineTo((x + (dir ? 0 : 1)) * CELLPX, (y + (dir ? 1 : 0)) * CELLPX);
    }
    lg.lineCap = 'square'; lg.lineWidth = 4; lg.strokeStyle = '#d8ccb4'; lg.stroke(walls);
    lg.lineCap = 'butt'; lg.lineWidth = 5; lg.strokeStyle = blink ? '#ff7a4d' : '#e2b04a'; lg.stroke(moving);
    lg.lineWidth = 2; lg.strokeStyle = 'rgba(226,176,74,.7)'; lg.setLineDash([4, 4]); lg.stroke(gone); lg.setLineDash([]);
  }

  function paint(cv, V, whole, rotate) {
    const css = cv.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), size = Math.round(css * dpr);
    if (!size) return;
    if (cv.width !== size) cv.width = cv.height = size;
    const g = cv.getContext('2d'), { S, me, time } = V, c = size / 2, u = css / (whole ? 640 : 208) * dpr; // u: escala de iconos
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#12100d'; g.fillRect(0, 0, size, size);
    if (me.fx.blind > 0) return noise(g, size);
    const m = whole ? size / (2 * HALF + 3) : c / VIEW, yaw = whole || !rotate ? 0 : V.cam.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw);
    const ox = whole ? 0 : V.cam.x, oz = whole ? 0 : V.cam.z;
    g.translate(c, c); g.rotate(yaw); g.scale(m, m); g.translate(-ox, -oz);
    g.drawImage(layer, -HALF - PAD / K, -HALF - PAD / K, LAYER / K, LAYER / K);
    for (const e of S.ents) {
      const o = S.players.find((p) => p.id === e.owner);
      if (e.kind === 'miasma') { g.fillStyle = 'rgba(125,223,100,.35)'; g.beginPath(); g.arc(e.x, e.z, e.r, 0, 7); g.fill(); }
      if (e.kind === 'wall') { g.fillStyle = '#ff8a3d'; g.fillRect(e.x - e.w / 2, e.z - e.d / 2, Math.max(e.w, WALL_T), Math.max(e.d, WALL_T)); }
      if (e.kind === 'trap' && o?.team === me.team) { g.strokeStyle = '#7ddf64'; g.lineWidth = 0.5; g.beginPath(); g.arc(e.x, e.z, 1, 0, 7); g.stroke(); }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const lim = c - 9 * u; const Z = world.maze;
    if (S.vigil) for (const k of Z.cracks) if (world.zones.has(k.zone)) { const n = S.vigil.cracks[k.i] / VIGIL.planks, h = 1.6, ax = k.axis === 'x'; g.setTransform(1, 0, 0, 1, c, c); g.rotate(yaw); g.scale(m, m); g.translate(-ox, -oz); g.fillStyle = n > 0.5 ? '#e2b04a' : n > 0 ? '#ff9a3c' : '#ff4a2a'; g.fillRect(k.x - (ax ? h : 0.45), k.z - (ax ? 0.45 : h), ax ? h * 2 : 0.9, ax ? 0.9 : h * 2); g.setTransform(1, 0, 0, 1, 0, 0); }
    // Coordenadas de pantalla; `edge` pega el icono al borde
    const at = (x, z, edge) => {
      const dx = (x - ox) * m, dz = (z - oz) * m; let px = dx * cs - dz * sn, py = dx * sn + dz * cs;
      const k = Math.max(Math.abs(px), Math.abs(py)) / lim;
      if (k > 1) { if (!edge) return null; px /= k; py /= k; }
      return [c + px, c + py];
    };
    const stamp = (path, p, s, fill, stroke = '#12100d') => { if (!p) return; g.setTransform(s * u, 0, 0, s * u, p[0], p[1]); g.lineWidth = 3; g.strokeStyle = stroke; g.stroke(path); g.fillStyle = fill; g.fill(path); g.setTransform(1, 0, 0, 1, 0, 0); };
    const arrow = (p, a, s, fill) => {
      if (!p) return;
      g.setTransform(1, 0, 0, 1, p[0], p[1]); g.rotate(a); g.scale(s * u, s * u);
      g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath();
      g.lineWidth = 3; g.strokeStyle = '#12100d'; g.stroke(); g.fillStyle = fill; g.fill(); g.setTransform(1, 0, 0, 1, 0, 0);
    };
    if (S.vigil) {
      for (const d of Z.doors) if (!S.vigil.doors[d.i]) stamp(PATHS.lock, at(d.x, d.z), whole ? 0.9 : 0.7, '#e2b04a');
      for (const s of Z.stations) if (world.zones.has(s.zone)) stamp(PATHS[s.kind === 'wall' ? 'ammo' : s.kind === 'altar' ? 'crown' : s.kind === 'forge' ? 'melee' : 'flame'], at(s.x, s.z), whole ? 0.75 : 0.55, s.kind === 'wall' ? '#ece3d0' : S.vigil.flame || s.kind === 'flame' ? '#ffb12e' : '#7b6c56');
      const q = Z.plinths[S.vigil.urn.at]; if (world.zones.has(q.zone)) stamp(PATHS.urn, at(q.x, q.z), whole ? 0.95 : 0.8, '#7dffcf');
      for (const d of S.vigil.drops) stamp(PATHS.boon, at(d.x, d.z, true), 0.9, '#ffd875');
    }
    for (const k of S.pickups) if (k.up && (full || seen[idx(...worldToCell(k.x, k.z))])) stamp(PATHS.cross, at(k.x, k.z), whole ? 1 : 0.8, '#9be15d');
    for (const d of marks) { const p = at(d.x, d.z); if (p) { g.lineWidth = 2.5 * u; g.strokeStyle = d.c; g.beginPath(); const r = 4.5 * u; g.moveTo(p[0] - r, p[1] - r); g.lineTo(p[0] + r, p[1] + r); g.moveTo(p[0] + r, p[1] - r); g.lineTo(p[0] - r, p[1] + r); g.stroke(); } }
    for (const b of S.mobs) if (b.on && beasts.has(b.id)) { const p = at(b.x, b.z); if (p) { const r = (b.k === 'boss' ? 6.5 : b.k === 'cyclops' ? 5.2 : 3.6) * u; g.fillStyle = { goblin: '#b9d63c', hound: '#ff9a3c', amphora: '#e0703a', shade: '#8fe3ff', gorgon: '#e6ff4a', cyclops: '#c9a6e0' }[b.k] || '#ff4a2a'; g.strokeStyle = '#12100d'; g.lineWidth = 1.5 * u; g.beginPath(); g.moveTo(p[0], p[1] + r); g.lineTo(p[0] - r, p[1] - r); g.lineTo(p[0], p[1] - r * 0.4); g.lineTo(p[0] + r, p[1] - r); g.closePath(); g.stroke(); g.fill(); } }
    if (S.gate >= 0) { const q = world.maze.gates[S.gate]; stamp(PATHS.gate, at(q.x, q.z, true), 1.05 + 0.12 * Math.sin(time * 5), '#ffd875'); }
    for (const s of S.sigils) if (!s.by) stamp(PATHS.sigil, at(s.x, s.z, true), s.home ? 0.85 : 1, s.home ? '#e2b04a' : '#fff1c9', s.home ? '#12100d' : '#ff7a4d');
    for (const [e, p] of decoys) if (p) { const o = S.players.find((q) => q.id === e.owner); if (o) arrow(at(e.x, e.z), yaw - e.yaw, o.team === me.team ? 0.6 : 0.9, playerColor(S, o)); }
    for (const p of S.players) {
      if (p.id === me.id || !p.alive || !known.get(p.id)) continue;
      const q = at(p.x, p.z, p.marked || p.team === me.team);
      if (p.marked && q) { g.strokeStyle = '#ff5a45'; g.lineWidth = 2 * u; g.beginPath(); g.arc(q[0], q[1], (9 + 4 * ((time * 1.5) % 1)) * u, 0, 7); g.stroke(); }
      arrow(q, yaw - p.yaw, 0.9, playerColor(S, p));
    }
    if (me.alive) {
      const p = at(me.x, me.z), a = yaw - me.yaw, w = V.cam.fov * Math.PI / 360 * 1.2;
      if (p) { g.fillStyle = 'rgba(236,227,208,.13)'; g.beginPath(); g.moveTo(...p); g.arc(p[0], p[1], (whole ? 60 : 70) * u, a - Math.PI / 2 - w, a - Math.PI / 2 + w); g.fill(); }
      arrow(p, a, 1.15, '#ffffff');
    }
  }
  function noise(g, size) {
    const s = size / 32;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const v = Math.random() * 70 | 0; g.fillStyle = `rgb(${v + 14},${v * 0.8 + 10 | 0},${v * 0.7 + 8 | 0})`; g.fillRect(x * s, y * s, s + 1, s + 1); }
  }

  return {
    reset,
    death(e, color, now) { marks.push({ x: e.x, z: e.z, c: color, until: now + 10 }); },
    update(V, { rotate, bigOpen }) {
      if (world !== V.world) reset(V.world);
      const { me, S, time } = V;
      look -= V.dt; acc += V.dt;
      if (look <= 0) { // 8 Hz: línea de visión y niebla
        look = 0.125;
        for (const p of S.players) if (p.id !== me.id) known.set(p.id, knows(S, world, me, p));
        beasts.clear(); if (me.alive) for (const b of S.mobs) if (b.on && Math.hypot(b.x - me.x, b.z - me.z) < 26 && world.los({ x: me.x, y: me.y + 1.6, z: me.z }, { x: b.x, y: 1.2, z: b.z })) beasts.add(b.id);
        decoys.clear();
        for (const e of S.ents) if (e.kind === 'decoy') { const o = S.players.find((p) => p.id === e.owner); decoys.set(e, o?.team === me.team || (me.alive && world.los({ x: me.x, y: me.y + 1.6, z: me.z }, { x: e.x, y: 1.2, z: e.z }))); }
        if (me.alive) { const c = idx(...worldToCell(me.x, me.z)); if (c !== cell || dirty) { cell = c; discover(me); } }
        if (marks.length) marks = marks.filter((d) => d.until > time);
      }
      if (acc < 1 / 32) return;
      acc = 0;
      full = !!me.items.map;
      const blink = S.phase === 'live' && S.shiftIn <= RULES.shiftWarn && Math.floor(S.shiftIn * 3) % 2 === 0;
      const s = (world.doorKey || '') + world.shift + '|' + blink + '|' + full;
      if (s !== sig) { sig = s; dirty = true; cell = -1; }
      if (dirty) { redraw(blink); dirty = false; }
      if (bigOpen) paint(big, V, true, false); else paint(canvas, V, false, rotate);
    },
  };
}
