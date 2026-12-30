import { describe, it, expect } from 'vitest';
import { Match } from '../../src/core/match.js';
import { BotBrain } from '../../src/core/bots.js';
import { generateSuperMaze, hazardAt } from '../../src/core/supermaze.js';
import { distField, isClosed } from '../../src/core/maze.js';
import { dist2d } from '../../src/core/world.js';
import { ST } from '../../src/core/mobs.js';
import { resolveShot } from '../../src/core/gun.js';
import { shotTargets, objective, hasThread } from '../../src/core/view.js';
import { MAZE, MOBS, VILLAINS, WAVES, NADE, WEAPONS, CHAR_IDS, MOVE } from '../../src/core/config.js';

const DT = 1 / 30;
const mk = (o = {}, chars = ['kite', 'brann', 'iria', 'nox']) => new Match({ seed: 7, game: 'maze', players: chars.map((char, i) => ({ id: 'p' + i, name: 'P' + i, char })), ...o, rules: { firstBuyTime: 0.01, ...o.rules } });
const live = (...a) => { const m = mk(...a); m.update(DT); m.update(DT); m.drainEvents(); return m; };
const run = (m, s) => { for (let t = 0; t < s - 1e-9; t += DT) m.update(DT); };
const quiet = (m) => { m.mobs.list.forEach((o) => { o.on = false; o.wait = 1e9; }); m.world.maze.hazards.length = 0; return m; };
const ev = (m, t) => m.drainEvents().filter((e) => e.t === t);
const wake = (m, id, x, z) => { const o = m.mobs.list.find((q) => q.id === id); m.mobs.appear(o, { x, z }); o.ccd = 0; return o; };
const lair = (m, i = 0) => { const { x, z } = m.world.maze.lairs[i]; return { x, z }; };

describe('generador', () => {
  const list = Array.from({ length: 40 }, (_, i) => generateSuperMaze(i * 7331 + 1));
  it('todo conectado en los dos estados, con la salida lejos y una sola', () => {
    for (const m of list) {
      expect(m.gates.length).toBe(1); const g = m.g, out = g.idx(...g.worldToCell(m.gates[0].px, m.gates[0].pz));
      expect(m.room[out]).toBe('gate0'); expect(Math.min(...g.cellOf(out), ...g.cellOf(out).map((v) => g.N - 1 - v))).toBe(0); // en el borde
      for (const s of [0, 1]) { const d = distField(m, g.idx(g.C, g.C), s); expect(Math.min(...d)).toBe(0); expect(d[out]).toBeGreaterThanOrEqual(MAZE.minPath); }
    }
  });
  it('los muros cambian de verdad el camino y la salida no sale siempre en el mismo lado', () => {
    let moved = 0; const sides = new Set();
    for (const m of list) { const g = m.g, out = g.idx(...g.worldToCell(m.gates[0].px, m.gates[0].pz)), [a, b] = [0, 1].map((s) => distField(m, g.idx(g.C, g.C), s)[out]); if (a !== b) moved++; sides.add(m.gates[0].nx + ',' + m.gates[0].nz); }
    expect(moved).toBeGreaterThan(list.length * 0.5); expect(sides.size).toBe(4);
  });
  it('la misma semilla da el mismo laberinto', () => { const f = (m) => JSON.stringify([[...m.edges], m.hazards, m.pickups, m.props]); expect(f(generateSuperMaze(99))).toBe(f(generateSuperMaze(99))); });
  it('trampas y viales, en pasillos y sin taparse', () => {
    for (const m of list) {
      expect(m.hazards.length).toBe(MAZE.spikes + MAZE.saws); expect(m.pickups.length).toBeLessThanOrEqual(16);
      for (const h of [...m.hazards, ...m.pickups]) expect(m.room[m.g.idx(...m.g.worldToCell(h.x, h.z))]).toBe(null);
      for (const h of m.hazards) for (const k of m.pickups) expect(dist2d(h, k)).toBeGreaterThan(3);
    }
  });
});

describe('reglas del Super Maze', () => {
  it('el primero que toca la salida gana la ronda', () => {
    const m = quiet(live()), p = m.players[2]; Object.assign(p, m.exit()); m.update(DT);
    expect(m.phase).toBe('roundEnd'); expect(p.wins).toBe(1); expect(m.lastReason).toBe('escape'); expect(m.drainEvents().some((e) => e.t === 'escape' && e.id === 'p2')).toBe(true);
  });
  it('atravesando muros (Vesper) no se puede salir', () => { const m = quiet(live()), p = m.players[0]; Object.assign(p, m.exit()); p.fx.ghost = 1; m.update(DT); expect(m.phase).toBe('live'); });
  it('al morir se reaparece en tu esquina del Claro', () => {
    const m = quiet(live()), p = m.players[1]; Object.assign(p, { x: 40, z: 40 }); p.fx.protect = 0; m.kill(p, null, 'saw'); run(m, m.R.respawn + 0.1);
    expect(p.alive).toBe(true); expect(m.world.roomAt(p.x, p.z)).toBe('heart'); expect(dist2d(p, m.world.maze.spawns[p.corner])).toBeLessThan(0.1);
  });
  it('en el Claro nadie hiere ni es herido, y allí se compra', () => {
    const m = quiet(live()), [a, b] = m.players; for (const p of [a, b]) p.fx.protect = 0;
    expect(m.damage(a, 50, b, 'pulse')).toBe(0); Object.assign(a, lair(m)); expect(m.damage(a, 50, b, 'pulse')).toBe(0); // ni disparando desde dentro
    Object.assign(b, { x: lair(m).x + 2, z: lair(m).z }); expect(m.damage(a, 50, b, 'pulse')).toBe(50);
    const c = m.players[2]; c.money = 5000; m.cmd('p2', { c: 'buy', item: 'wasp' }); expect(c.primary).toBe('wasp'); m.cmd('p2', { c: 'buy', item: 'compass' }); expect(c.items.compass).toBe(false);
    Object.assign(c, lair(m, 1)); m.cmd('p2', { c: 'buy', item: 'reaper' }); expect(c.primary).toBe('wasp');
  });
  it('los muros se mueven cada cierto tiempo; al final se revela la salida y hay ganador', () => {
    const m = quiet(live()); run(m, m.R.shiftEvery + 0.2); expect(m.shift).toBe(1); expect(m.gate).toBe(-1);
    m.t = m.R.collapseAt; m.update(DT); expect(m.gate).toBe(0); expect(ev(m, 'gate').length).toBe(1);
    const p = m.players[3], g = m.exit(); p.x = g.x + m.world.maze.gates[0].nx * 5; p.z = g.z + m.world.maze.gates[0].nz * 5; m.t = m.R.hardCap; m.update(DT);
    expect(m.lastReason).toBe('time'); expect(p.wins).toBe(1);
  });
  it('en equipos gana el equipo entero', () => { const m = quiet(live({ mode: 'teams' })); Object.assign(m.players[0], m.exit()); m.update(DT); expect(m.players.map((p) => p.wins)).toEqual([1, 1, 0, 0]); });
  it('el hilo enseña la salida solo a quien se lo ha ganado', () => {
    const m = quiet(live()), S = m.snapshot(), me = S.players[2]; expect(hasThread(S, me)).toBe(false); expect(objective(S, m.world, me).id).toBe('gate0');
    m.players[2].ult = 999; m.cmd('p2', { c: 'x' }); const T = m.snapshot(); expect(hasThread(T, T.players[2])).toBe(true); run(m, MAZE.iriaThread + 0.1); const U = m.snapshot(); expect(hasThread(U, U.players[2])).toBe(false);
  });
});

describe('trampas', () => {
  it('los pinchos hieren solo cuando están fuera, avisan antes y se pueden saltar', () => {
    const m = live(), h = m.world.maze.hazards.find((q) => q.kind === 'spikes'), p = m.players[0]; m.mobs.list.forEach((o) => { o.on = false; o.wait = 1e9; });
    let hits = 0, up = false, warned = false;
    for (let t = 0; t < MAZE.spikeEvery * 2; t += DT) {
      Object.assign(p, { x: h.x, z: h.z, y: 0, hp: 100 }); p.fx.protect = 0; m.update(DT); const s = hazardAt(h, m.now); if (s.warn) warned = true; if (s.on && !up) expect(warned).toBe(true); up = s.on;
      const e = ev(m, 'hit'); hits += e.length; if (e.length) { expect(s.on).toBe(true); expect(e[0].dmg).toBe(MAZE.spikeDmg); expect(e[0].sx).toBeCloseTo(h.x, 1); }
    }
    expect(hits).toBe(2);
    for (let t = 0; t < MAZE.spikeEvery; t += DT) { Object.assign(p, { x: h.x, z: h.z, y: 0.8, hp: 100 }); m.update(DT); expect(ev(m, 'hit').length).toBe(0); }
  });
  it('la sierra recorre el pasillo y no se sale de él', () => {
    const m = generateSuperMaze(5);
    for (const h of m.hazards.filter((q) => q.kind === 'saw')) for (let t = 0; t < 6; t += 0.05) { const s = hazardAt(h, t); expect(Math.abs(s.x - h.x) + Math.abs(s.z - h.z)).toBeLessThan(1.6); }
  });
});

describe('criaturas', () => {
  it('el duende llega por los pasillos, avisa y muerde', () => {
    const m = quiet(live()), p = m.players[0], l = lair(m); Object.assign(p, { x: l.x, z: l.z }); p.fx.protect = 0;
    const f = m.world.field(p.x, p.z), g = m.world.g, c = [...f].findIndex((d) => d === 6), at = g.cellToWorld(...g.cellOf(c)); wake(m, 'g0', at.x, at.z);
    let wind = 0; for (let t = 0; t < 12 && p.hp === 100; t += DT) { m.update(DT); if (m.mobs.byId('g0')?.st === ST.windup) wind += DT; }
    expect(p.hp).toBe(100 - MOBS.goblin.dmg); expect(wind).toBeGreaterThan(MOBS.goblin.windup * 0.8);
  });
  it('se le mata a tiros y paga', () => {
    const m = quiet(live()), p = m.players[0], l = lair(m); Object.assign(p, { x: l.x, z: l.z - 4, yaw: Math.PI }); const o = wake(m, 'g1', l.x, l.z + 2), S = m.snapshot(), cash = p.money;
    const r = resolveShot(m.world, { x: p.x, y: MOVE.eye, z: p.z }, [{ x: 0, y: -0.15, z: 0.9887 }], shotTargets(S, S.players[0])); expect(r.hits[0]).toMatchObject({ id: 'g1', head: false });
    for (let i = 0; i < 2; i++) { m.now += 1; m.cmd('p0', { c: 'fire', w: 'pulse', o: [0, 0, 0], ends: [], hits: r.hits }); }
    expect(o.on).toBe(false); expect(p.money).toBe(cash + MOBS.goblin.money); expect(p.stats.mob).toBe(1); expect(WEAPONS.pulse.dmg * 2).toBeGreaterThanOrEqual(MOBS.goblin.hp);
  });
  it('el minotauro avisa, embiste en línea recta y se aturde contra el muro', () => {
    const m = quiet(live()), p = m.players[0], l = lair(m); Object.assign(p, { x: l.x + 6, z: l.z }); p.fx.protect = 0; const b = wake(m, 'b0', l.x - 6, l.z); m.players.slice(1).forEach((q) => { q.alive = true; });
    let aim = 0, stun = false; for (let t = 0; t < 6 && !stun; t += DT) { if (b.st === ST.aim) { aim += DT; p.hp = 100; } if (b.st === ST.charge) p.z = l.z + 6; m.update(DT); stun = b.st === ST.stun; } // se aparta a tiempo
    expect(aim).toBeGreaterThan(0.8); expect(stun).toBe(true); expect(p.hp).toBe(100);
    const hp = b.hp; m.mobs.hurt(b, 10, p, 'pulse'); expect(hp - b.hp).toBeCloseTo(10 * MOBS.boss.charge.stunMul);
  });
  it('matar a un jefe cura, paga y enseña el camino', () => {
    const m = quiet(live()), p = m.players[1]; Object.assign(p, lair(m)); p.hp = 20; const b = wake(m, 'b0', p.x + 3, p.z), cash = p.money; m.mobs.hurt(b, 9999, p, 'pulse');
    expect(p.hp).toBe(100); expect(p.money).toBe(cash + MOBS.boss.money); expect(p.fx.thread).toBe(MOBS.boss.thread); expect(ev(m, 'mobDie')[0]).toMatchObject({ k: 'boss', by: 'p1' });
  });
  it('granada, cepo y cuerpo a cuerpo también les hacen daño', () => {
    const m = quiet(live({}, ['mora', 'kite', 'iria', 'nox'])), p = m.players[0], l = lair(m); Object.assign(p, { x: l.x, z: l.z, yaw: 0 }); p.fx.protect = 0; const o = wake(m, 'g2', l.x, l.z - 1.6);
    m.cmd('p0', { c: 'melee' }); expect(o.on).toBe(false);
    const b = wake(m, 'b0', l.x, l.z - 3); m.mobs.blast({ x: b.x + 1, y: 0.2, z: b.z }, NADE.radius, NADE.dmg, p); expect(b.hp).toBeLessThan(MOBS.boss.hp);
  });
  const duel = (type, dx, chars) => { const m = quiet(live({}, chars)), l = lair(m), p = m.players[0]; Object.assign(p, { x: l.x, z: l.z, y: 0, hp: 100, armor: 0, yaw: -Math.PI / 2 }); p.fx.protect = 0; const o = m.mobs.list.find((q) => q.id === 'g0'); m.mobs.appear(o, { x: l.x + dx, z: l.z }, type); o.ccd = 0; return { m, p, o, l }; };
  const until = (m, f, s = 5) => { for (let t = 0; t < s; t += DT) { m.update(DT); if (f()) return true; } return false; };
  it('la Gorgona petrifica a quien la mira, y a quien aparta la vista no', () => {
    const a = duel('gorgon', 6); expect(until(a.m, () => a.p.fx.root > 0)).toBe(true); expect(a.p.hp).toBeLessThan(100);
    const b = duel('gorgon', 6); b.p.yaw = Math.PI / 2; expect(until(b.m, () => ev(b.m, 'gaze').length > 0)).toBe(true); expect(b.p.fx.root).toBe(0); expect(b.p.hp).toBe(100);
  });
  it('el rayo del Cíclope avisa, alcanza de pie y pasa por encima de quien se agacha', () => {
    for (const low of [false, true]) { const { m, p, o } = duel('cyclops', 6); let aim = 0; expect(until(m, () => { if (o.st === ST.aim) aim += DT; p.low = low; return ev(m, 'beam').length > 0; })).toBe(true); expect(aim).toBeGreaterThan(1); expect(p.hp).toBe(low ? 100 : 100 - MOBS.cyclops.beam.dmg); }
  });
  it('el Cerbero salta sobre su presa', () => { const { m, p, o } = duel('hound', 6); let leap = false; expect(until(m, () => { leap ||= o.st === ST.charge; return p.hp < 100; })).toBe(true); expect(leap).toBe(true); });
  it('el Ánfora revienta y también hiere a los monstruos; quien la rompe se lleva el mérito', () => {
    const { m, p, o, l } = duel('amphora', 2); expect(until(m, () => p.hp < 100)).toBe(true); expect(o.on).toBe(false);
    const q = duel('amphora', 6), g = wake(q.m, 'g1', q.l.x + 6, q.l.z + 1), r = q.m.players[1]; Object.assign(r, { x: q.l.x + 5, z: q.l.z, hp: 5, armor: 0 }); r.fx.protect = 0; q.m.mobs.hurt(q.o, 999, q.p, 'pulse');
    expect(g.on).toBe(false); expect(r.alive).toBe(false); expect(q.p.stats.k).toBe(1); expect(l).toBeTruthy();
  });
  it('el Espectro atraviesa los muros en línea recta', () => {
    const { m, p, o, l } = duel('shade', 6); let inside = 0; Object.assign(o, { x: l.x + 14, z: l.z + 5 }); const d0 = dist2d(o, p);
    until(m, () => { const q = { x: o.x, y: 0, z: o.z }; if (m.world.resolve(q, 0.3)) inside++; return p.hp < 100; }, 8); expect(inside).toBeGreaterThan(3); expect(p.hp).toBeLessThan(100); expect(d0).toBeGreaterThan(10);
  });
  it('oleadas: crecen, estrenan un villano cada una, se endurecen y traen al cazador', () => {
    const m = live(), W = m.mobs, got = []; m.world.maze.hazards.length = 0; const spots = m.world.maze.lairs; let seen = new Set();
    for (let t = 0; t < 200; t += DT) { m.players.forEach((p, i) => Object.assign(p, { x: spots[i].x, z: spots[i].z, hp: 100, alive: true })); m.update(DT); got.push(...ev(m, 'wave')); for (const o of W.list) if (o.on) { seen.add(o.type); if (o.hunt) seen.add('hunter'); if (t % 3 < DT) W.hurt(o, o.home && !o.hunt ? 0 : 9999, null); } }
    expect(got.length).toBeGreaterThanOrEqual(6); expect(got[2].size).toBeGreaterThan(got[0].size); expect(new Set(got.slice(0, 5).map((e) => e.fresh)).size).toBe(5); expect(got[WAVES.hunter - 1].hunter).toBe(true);
    for (const k of [...VILLAINS, 'hunter']) expect(seen).toContain(k);
    expect(W.tough('goblin').hp).toBeGreaterThan(MOBS.goblin.hp);
  });
  it('nunca entran en el Claro ni acaban dentro de un muro', () => {
    const m = live(); let ticks = 0;
    for (let t = 0; t < 40; t += DT) { m.players.forEach((p, i) => { const q = m.world.maze.spawns[i]; Object.assign(p, { x: q.x * 1.75, z: q.z * 1.75, hp: 100, alive: true }); m.world.resolve(p); }); m.update(DT); for (const o of m.mobs.alive()) { ticks++; expect(m.world.isSafe(o.x, o.z)).toBe(false); if (o.K.ghost) continue; const q = { x: o.x, y: 0, z: o.z }; m.world.resolve(q, 0.3); expect(dist2d(q, o)).toBeLessThan(0.25); } }
    expect(ticks).toBeGreaterThan(1000);
  });
});

it('los bots encuentran la salida solos y sin atascarse', () => {
  for (const [seed, skill, mode] of [[3, 1, 'ffa'], [4, 0, 'ffa'], [5, 2, 'teams']]) {
    const m = new Match({ seed, mode, game: 'maze', wins: 1, players: [0, 1, 2, 3].map((i) => ({ id: 'p' + i, name: 'B' + i, char: CHAR_IDS[(seed + i) % 6], bot: true, skill })), rules: { firstBuyTime: 1, roundEndTime: 0.1 } });
    const bots = m.players.map((p) => new BotBrain(m, p.id, skill)); let n = 0;
    while (m.phase !== 'matchEnd' && n++ < 30 * 60 * 25) { if (m.phase !== 'roundEnd') bots.forEach((b) => b.update(DT)); m.update(DT); m.drainEvents(); }
    expect(m.phase).toBe('matchEnd'); expect(m.lastReason).toBe('escape');
  }
}, 60000);
it('el snapshot sigue siendo JSON puro y ligero', () => { const s = JSON.stringify(live().snapshot()); expect(JSON.parse(s).mobs.length).toBe(5 + WAVES.slots); expect(s.length).toBeLessThan(7000); });
it('cada muro móvil está cerrado en un estado y abierto en el otro', () => { const m = generateSuperMaze(12); for (const e of m.shifters) expect(isClosed(m.edges[e], 0)).not.toBe(isClosed(m.edges[e], 1)); });
