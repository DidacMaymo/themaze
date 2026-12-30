import { describe, it, expect } from 'vitest';
import { Match } from '../../src/core/match.js';
import { BotBrain } from '../../src/core/bots.js';
import { generateVigil, offerAt, roman, inside } from '../../src/core/vigil.js';
import { distField } from '../../src/core/maze.js';
import { World, dist2d } from '../../src/core/world.js';
import { ST } from '../../src/core/mobs.js';
import { Gun, resolveShot } from '../../src/core/gun.js';
import { shotTargets } from '../../src/core/view.js';
import { speedMul } from '../../src/core/body.js';
import { diff, patch } from '../../src/net/delta.js';
import { VIGIL, PERKS, WEAPONS, MOBS } from '../../src/core/config.js';

const DT = 1 / 30;
const mk = (n = 2, o = {}) => new Match({ seed: 5, game: 'vigil', players: ['kite', 'brann', 'iria', 'vesper'].slice(0, n).map((char, i) => ({ id: 'p' + i, name: 'P' + i, char })), ...o, rules: { firstBuyTime: 0.01 } });
const run = (m, s) => { for (let t = 0; t < s - 1e-9; t += DT) m.update(DT); };
const live = (n) => { const m = mk(n); m.update(DT); m.update(DT); m.drainEvents(); return m; };
const quiet = (m) => { m.mobs.waves = () => {}; m.mobs.list.forEach((o) => { o.on = false; }); return m; };
const calm = (n) => { const m = quiet(live(n)); for (const p of m.players) p.fx.protect = 0; return m; };
const ev = (m, t) => m.drainEvents().filter((e) => e.t === t);
const put = (p, q) => Object.assign(p, { x: q.x, z: q.z });
const st = (m, kind, item) => m.world.maze.stations.find((s) => s.kind === kind && (!item || s.item === item));
const lost = (m, x, z, id = 'g0') => { const o = m.mobs.list.find((q) => q.id === id); m.mobs.appear(o, { x, z }, 'lost'); o.K = { ...o.K, hp: 60 }; o.hp = 60; return o; };
const use = (m, p) => m.cmd(p.id, { c: 'use' });

describe('santuario', () => {
  const list = Array.from({ length: 12 }, (_, i) => generateVigil(i * 991 + 1));
  it('con todos los sellos abiertos se llega a todo, mueva lo que se mueva', () => {
    for (const Z of list) for (const s of [0, 1]) {
      const d = distField(Z, Z.g.idx(...Z.g.worldToCell(Z.spawns[0].x, Z.spawns[0].z)), s, new Set(Z.cracks.map((c) => c.e)));
      for (let c = 0; c < d.length; c++) expect(d[c] >= 0, `celda ${Z.g.cellOf(c)} turno ${s}`).toBe(Z.room[c] !== '.');
    }
  });
  it('cada estación, sello y grieta se usa desde dentro y ningún objeto la tapa', () => {
    const Z = list[0], w = new World(Z); w.setDoors(Z.doors.map(() => 1));
    for (const s of [...Z.stations, ...Z.plinths]) { const q = { x: s.x + s.nx * 1.1, y: 0, z: s.z + s.nz * 1.1 }, r = { ...q }; w.resolve(r); expect(dist2d(q, r), s.id).toBeLessThan(0.3); expect(w.roomAt(q.x, q.z)).toBe(s.zone); }
    for (const c of Z.cracks) { const r = { ...c.in, y: 0 }; w.resolve(r); expect(dist2d(c.in, r), c.id).toBeLessThan(0.05); expect(w.roomAt(c.in.x, c.in.z)).toBe(c.zone); expect(inside(Z, c.out.x, c.out.z)).toBe(false); }
    for (const st of Z.stations) for (const s of [0, 1]) { w.setShift(s); const c = Z.g.worldToCell(st.x, st.z), n = Z.g.worldToCell(st.x - st.nx * 5, st.z - st.nz * 5); expect(w.edgeClosed(Z.g.edgeBetween(...c, ...n)), st.id).toBe(true); } // siempre contra un muro
  });
  it('nadie sale por una grieta, pero se dispara a través', () => {
    const Z = list[0], w = new World(Z), c = Z.cracks[1], p = { x: c.x, y: 0, z: c.z + c.nz * 0.1 }; w.resolve(p); expect(Math.abs(p.z - c.z)).toBeGreaterThan(0.6);
    const at = (o, y) => ({ x: o.x, y, z: o.z }); expect(w.los(at(c.in, 1.5), at(c.out, 1.4))).toBe(true); expect(w.los(at(c.in, 0.4), at(c.out, 0.4))).toBe(false);
  });
  it('los romanos', () => expect([1, 4, 9, 14, 40, 99].map(roman)).toEqual(['I', 'IV', 'IX', 'XIV', 'XL', 'XCIX']));
});

describe('horda', () => {
  it('oleadas crecientes que terminan al caer el último', () => {
    const m = live(1); run(m, 3); expect(m.mobs.wave).toBe(1); const size = m.mobs.left(); expect(size).toBeGreaterThan(4);
    m.players[0].fx.protect = 1e9; for (let i = 0; i < 40 && !m.mobs.resting; i++) { run(m, 1); m.mobs.alive().forEach((o) => m.mobs.hurt(o, 999, m.players[0], 'pulse')); }
    expect(m.mobs.resting).toBe(true); expect(ev(m, 'waveEnd').length).toBe(1); const s = m.shift; run(m, VIGIL.rest + 0.3); expect(m.mobs.wave).toBe(2); expect(m.shift).toBe(s + 1); expect(m.mobs.count(12)).toBeGreaterThan(m.mobs.count(2) * 3);
  });
  it('arrancan las tablas, trepan y van a por ti', () => {
    const m = calm(1), o = lost(m, 0, 0), c = m.world.maze.cracks[1], p = m.players[0]; put(p, { x: 0, z: 9 }); p.fx.protect = 1e9; put(o, c.out); o.crack = c; o.off = 0; m.mobs.enter(o, ST.out);
    run(m, VIGIL.plankBreak * 2 + 0.3); expect(m.watch.cracks[1]).toBe(VIGIL.planks - 2); expect(inside(m.world.maze, o.x, o.z)).toBe(false);
    run(m, VIGIL.plankBreak * 3 + VIGIL.climb + 1); expect(m.watch.cracks[1]).toBe(0); expect(inside(m.world.maze, o.x, o.z)).toBe(true); expect(o.crack).toBe(null); p.fx.protect = 0; const d = dist2d(o, p); run(m, 1); expect(dist2d(o, p)).toBeLessThan(d);
  });
  it('no persiguen a través de un sello cerrado', () => {
    const m = calm(1), o = lost(m, -20, 0), p = m.players[0]; put(p, { x: -8, z: 10 }); run(m, 3); expect(m.world.roomAt(o.x, o.z)).toBe('B');
    m.watch.doors[0] = 1; m.world.setDoors(m.watch.doors); p.fx.protect = 0; p.perks = []; const a = dist2d(o, p); run(m, 4); expect(dist2d(o, p)).toBeLessThan(a);
  });
  it('la máscara es el punto débil y paga más', () => {
    const m = calm(1), p = m.players[0]; put(p, { x: 0, z: 24 }); const o = lost(m, 0, 14), S = m.snapshot(), T = shotTargets(S, S.players[0]);
    const aim = (y) => { const L = Math.hypot(10, y - 1.62); return resolveShot(m.world, { x: 0, y: 1.62, z: 24 }, [{ x: 0, y: (y - 1.62) / L, z: -10 / L }], T).hits[0]; };
    expect(aim(1.7).head).toBe(true); expect(aim(1).head).toBe(false);
    o.hp = 1; const money = p.money; m.cmd('p0', { c: 'fire', w: 'pulse', hits: [aim(1.7)] }); expect(o.on).toBe(false); expect(p.money - money).toBe(VIGIL.headMoney + VIGIL.hitMoney); expect(p.stats.mob).toBe(1);
  });
  it('Keraunos salta de uno a otro', () => {
    const m = calm(1), p = m.players[0]; put(p, { x: 0, z: 24 }); p.primary = 'keraunos'; const L = [0, 1, 2].map((i) => lost(m, i * 2 - 2, 14, 'g' + i));
    m.cmd('p0', { c: 'fire', w: 'keraunos', hits: [{ id: 'g0', n: 1, dist: dist2d(p, L[0]) }] }); expect(L.every((o) => !o.on)).toBe(true); expect(ev(m, 'chain')[0].pts.length).toBe(3);
  });
});

describe('compras', () => {
  it('un sello abre zona, camino y grietas nuevas', () => {
    const m = calm(1), p = m.players[0], d = m.world.maze.doors[0]; put(p, { x: d.x + 1, z: d.z }); expect(m.world.zones.has('B')).toBe(false); expect(m.world.edgeClosed(d.e)).toBe(true);
    p.money = d.price - 1; use(m, p); expect(m.watch.doors[0]).toBe(0); expect(ev(m, 'deny').length).toBe(1);
    p.money = d.price; use(m, p); expect(p.money).toBe(0); expect(m.world.zones.has('B')).toBe(true); expect(m.world.edgeClosed(d.e)).toBe(false);
  });
  it('arma de la pared, luego su munición; sin tienda', () => {
    const m = calm(1), p = m.players[0], s = st(m, 'wall', 'thunder'); p.money = 5000; m.cmd('p0', { c: 'buy', item: 'reaper' }); expect(p.primary).toBe(null);
    put(p, s); use(m, p); expect(p.primary).toBe('thunder'); expect(p.money).toBe(5000 - VIGIL.walls.thunder); m.drainEvents(); use(m, p); expect(ev(m, 'ammo')[0]).toMatchObject({ id: 'p0', w: 'thunder' }); expect(p.money).toBe(5000 - VIGIL.walls.thunder * 1.4);
  });
  it('ofrendas y forja esperan a la Llama', () => {
    const m = calm(1), p = m.players[0]; p.perks = []; p.money = 9000; put(p, st(m, 'altar', 'seed')); use(m, p); expect(p.perks).toEqual([]); expect(offerAt(m.snapshot(), m.world.maze, p).why).toMatch(/Llama/);
    put(p, st(m, 'flame')); use(m, p); expect(m.watch.flame).toBe(true); put(p, st(m, 'altar', 'seed')); use(m, p); expect(p.perks).toEqual(['seed']); expect(p.money).toBe(9000 - PERKS.seed.price);
    put(p, st(m, 'forge')); use(m, p); expect(p.forged.pulse).toBe(true); put(p, { x: 0, z: 24 }); const o = lost(m, 0, 14); o.hp = 1000; m.cmd('p0', { c: 'fire', w: 'pulse', hits: [{ id: 'g0', n: 1, dist: 10 }] }); expect(1000 - o.hp).toBeCloseTo(WEAPONS.pulse.dmg * VIGIL.forge.mul, 3);
  });
  it('la urna gira, solo su dueño recoge y a la larga cambia de sitio', () => {
    const m = calm(2), [p, q] = m.players, U = m.watch.urn; p.money = q.money = 1e5; const at = U.at; put(p, m.world.maze.plinths[at]); put(q, p); use(m, p); expect(U.st).toBe(1); use(m, q); run(m, VIGIL.urn.spin + 0.1); expect(U.st).toBe(2);
    use(m, q); expect(q.primary).toBe(null); use(m, p); expect(p.primary).toBeTruthy(); expect(U.st).toBe(0); U.left = 1; use(m, p); run(m, VIGIL.urn.spin + VIGIL.urn.keep + 0.3); expect(U.at).not.toBe(at);
  });
  it('reparar una grieta: despacio y con tope de ganancias', () => {
    const m = calm(1), p = m.players[0], c = m.world.maze.cracks[1]; m.watch.cracks[1] = 0; put(p, c.in); p.use = true; const money = p.money; run(m, VIGIL.plankFix * 5 + 0.3); expect(m.watch.cracks[1]).toBe(VIGIL.planks); expect(p.money - money).toBe(5 * VIGIL.plankMoney);
    p.fixed = VIGIL.plankCap; m.watch.cracks[1] = 0; const now = p.money; run(m, 1); expect(m.watch.cracks[1]).toBeGreaterThan(0); expect(p.money).toBe(now);
  });
});

describe('caer y levantarse', () => {
  it('un aliado te levanta; entre vosotros no os herís', () => {
    const m = calm(2), [a, b] = m.players; expect(m.damage(a, 50, b, 'pulse')).toBe(0); m.damage(a, 200, null, 'lost'); expect(a.alive).toBe(true); expect(a.down).toBeGreaterThan(0); expect(m.phase).toBe('live');
    expect(speedMul(a)).toBeLessThan(0.4); put(b, { x: a.x + 1, z: a.z }); b.use = true; run(m, VIGIL.raise + 0.2); expect(a.down).toBe(0); expect(a.hp).toBe(VIGIL.raiseHp); expect(b.stats.raise).toBe(1);
  });
  it('si nadie llega, cae hasta la siguiente oleada y vuelve sin arma', () => {
    const m = calm(2), a = m.players[0]; a.primary = 'reaper'; put(m.players[1], { x: 11, z: 26 }); m.damage(a, 200, null, 'lost'); run(m, VIGIL.bleed + 0.2); expect(a.alive).toBe(false); m.watch.waveEnd(); expect(a.alive).toBe(true); expect(a.primary).toBe(null);
  });
  it('en solitario la semilla salva una vez; la segunda, se acaba', () => {
    const m = calm(1), p = m.players[0]; expect(p.perks).toEqual(['seed']); m.damage(p, 200, null, 'lost'); run(m, VIGIL.selfRise + 0.2); expect(p.down).toBe(0); expect(p.perks).toEqual([]); p.fx.protect = 0;
    m.damage(p, 200, null, 'lost'); m.update(DT); expect(m.phase).toBe('roundEnd'); expect(m.lastReason).toBe('overrun'); run(m, m.R.roundEndTime + 0.2); expect(m.phase).toBe('matchEnd');
  });
  it('sin golpes, la vida vuelve', () => { const m = calm(1), p = m.players[0]; m.damage(p, 60, null, 'lost'); run(m, VIGIL.regenAfter - 0.3); expect(p.hp).toBe(40); run(m, 4); expect(p.hp).toBe(100); });
});

describe('dones, munición y red', () => {
  it('cada don hace lo suyo', () => {
    const m = calm(2), p = m.players[0]; const L = [0, 1, 2].map((i) => lost(m, i * 3 - 3, 25, 'g' + i)); m.watch.cracks.fill(0); m.watch.boon('mason', p); expect(m.watch.cracks.every((n) => n === VIGIL.planks)).toBe(true);
    m.watch.boon('gold', p); const a = p.money; m.watch.pay(p, 10); expect(p.money - a).toBe(20); m.watch.boon('fury', p); L[0].hp = 900; m.mobs.hurt(L[0], 1, p, 'pulse'); expect(L[0].on).toBe(false); m.watch.boon('wrath', p); expect(m.mobs.alive().length).toBe(0);
    m.drainEvents(); m.watch.boon('quiver', p); expect(ev(m, 'ammo')[0].all).toBe(true);
  });
  it('la reserva se gasta y se repone', () => {
    const g = new Gun('pulse', true); g.res.pulse = 5; g.ammo = 0; expect(g.reload()).toBe(true); g.update(9); expect(g.ammo).toBe(5); expect(g.res.pulse).toBe(0); g.ammo = 0; expect(g.reload()).toBe(false); g.restock('pulse'); expect(g.res.pulse).toBe(VIGIL.reserve.pulse); const f = new Gun('pulse'); f.ammo = 0; f.reload(); f.update(9); expect(f.ammo).toBe(WEAPONS.pulse.mag);
  });
  it('Vesper no se cuela en zonas selladas ni fuera', () => {
    const m = calm(1), w = m.world, b = { x: -10, y: 0, z: 17 }; expect(w.phaseTarget(b, Math.PI / 2, 3, 4)).toBe(null); w.resolve(b, 0.4, true); b.x = -20; w.resolve(b, 0.4, true); expect(b.x).toBe(-10);
  });
  it('el snapshot viaja por diferencias sin perder nada', () => { const m = live(3); run(m, 6); const A = m.snapshot(); m.watch.flame = true; m.players[0].perks = ['lion']; run(m, 4); const B = JSON.parse(JSON.stringify(m.snapshot())); expect(patch(structuredClone(A), JSON.parse(JSON.stringify(diff(A, B))))).toEqual(B); });
  it('los bots cooperan, compran y aguantan varias oleadas sin colgarse', () => {
    const m = new Match({ seed: 11, game: 'vigil', players: [0, 1, 2, 3].map((i) => ({ id: 'b' + i, name: 'B' + i, char: ['kite', 'mora', 'nox', 'vesper'][i], bot: true, skill: 1 })) }), B = m.players.map((p) => new BotBrain(m, p.id, 1));
    while (m.phase !== 'matchEnd' && m.now < 330) { for (const b of B) b.update(DT); m.update(DT); m.drainEvents(); for (const p of m.players) if (p.alive) expect(m.world.allowed(p.x, p.z)).toBe(true); }
    expect(m.mobs.wave).toBeGreaterThan(4); expect(m.players.some((p) => p.primary)).toBe(true); expect(m.watch.doors.some(Boolean)).toBe(true); expect(MOBS.lost.vigil).toBe(true);
  }, 60000);
});
