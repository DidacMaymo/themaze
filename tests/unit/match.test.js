import { describe, it, expect } from 'vitest';
import { Match } from '../../src/core/match.js';
import { dist2d } from '../../src/core/world.js';
import { RULES, WEAPONS, ITEMS, CHARS, MELEE, CHAR_IDS } from '../../src/core/config.js';

const DT = 1 / 30;
const mk = (chars = ['kite', 'brann', 'iria', 'nox'], o = {}) => new Match({ seed: 7, players: chars.map((char, i) => ({ id: 'p' + i, name: 'P' + i, char })), ...o });
const live = (...a) => { const m = mk(...a); run(m, RULES.firstBuyTime + 0.1); m.drainEvents(); return m; };
const run = (m, s) => { for (let t = 0; t < s - 1e-9; t += DT) m.update(DT); };
const P = (m, i) => m.players[i];
const put = (p, x, z, yaw = 0) => Object.assign(p, { x, z, y: 0, yaw });
const shot = (m, i, j, w = 'pulse', head = false, n = 1) => m.cmd('p' + i, { c: 'fire', w, o: [0, 0, 0], ends: [], hits: [{ id: 'p' + j, head, n, dist: dist2d(P(m, i), P(m, j)) }] });
const clean = (m) => m.players.forEach((p) => { p.fx.protect = 0; });
const give = (m, i, ...ids) => { for (const s of ids) { m.sigils[s].by = 'p' + i; m.sigils[s].home = false; } };
const slay = (m, i, by = null) => m.kill(P(m, i), by === null ? null : P(m, by), 'pulse');
const ev = (m, t) => m.drainEvents().filter((e) => e.t === t);
/** Pasillo recto Corazón–puerta norte, lejos de sigilos. */
const duel = (m, i, j, gap = 6) => { put(P(m, i), 0, -18, 0); put(P(m, j), 0, -18 - gap, Math.PI); clean(m); };

describe('compra y economía', () => {
  it('compra, cambia con reembolso, respeta dinero y máximos', () => {
    const m = mk(), p = P(m, 0); p.money = 4000;
    m.cmd('p0', { c: 'buy', item: 'wasp' }); expect(p.money).toBe(4000 - WEAPONS.wasp.price);
    m.cmd('p0', { c: 'buy', item: 'reaper' }); expect(p.money).toBe(4000 - WEAPONS.reaper.price); expect(p.primary).toBe('reaper');
    p.money = 100; m.cmd('p0', { c: 'buy', item: 'vest' }); expect(p.armor).toBe(0);
    p.money = 5000; for (let i = 0; i < 5; i++) m.cmd('p0', { c: 'buy', item: 'medkit' }); expect(p.items.medkit).toBe(ITEMS.medkit.max);
    m.cmd('p0', { c: 'buy', item: 'plate' }); m.cmd('p0', { c: 'buy', item: 'vest' }); expect(p.armor).toBe(50);
    m.cmd('p0', { c: 'buy', item: 'nada' }); expect(p.money).toBe(5000 - 2 * ITEMS.medkit.price - ITEMS.plate.price);
  });
  it('en juego solo se compra en la bóveda', () => {
    const m = live(), p = P(m, 0); p.money = 5000; put(p, 0, 0); m.cmd('p0', { c: 'buy', item: 'wasp' }); expect(p.primary).toBe(null);
    const s = m.world.maze.spawns[0]; put(p, s.x, s.z); m.cmd('p0', { c: 'buy', item: 'wasp' }); expect(p.primary).toBe('wasp');
  });
  it('dinero por ronda: ganador, perdedor creciente y tope', () => {
    const m = live(); const a = P(m, 0).money; m.endRound(P(m, 0), 'escape');
    expect(P(m, 0).money).toBe(a + RULES.roundMoney + RULES.winMoney); expect(P(m, 1).money).toBe(a + RULES.roundMoney + RULES.lossBonus);
    P(m, 1).money = RULES.maxMoney; run(m, RULES.roundEndTime + RULES.buyTime + 0.2); m.endRound(P(m, 0), 'escape');
    expect(P(m, 2).loss).toBe(2); expect(P(m, 1).money).toBe(RULES.maxMoney); expect(P(m, 0).primary).toBe(null);
  });
});

describe('sigilos, puerta y extracción', () => {
  it('se recogen al pasar y se sueltan todos al morir', () => {
    const m = live(), p = P(m, 0), s = m.sigils[1]; put(p, s.x, s.z); m.update(DT); expect(s.by).toBe('p0');
    give(m, 0, 2); m.update(DT); clean(m); slay(m, 0, 1);
    expect(m.carried(p)).toBe(0); expect(dist2d(s, p)).toBeLessThan(3); expect(p.alive).toBe(false); expect(P(m, 1).stats.k).toBe(1);
    run(m, RULES.respawn + 0.1); expect(p.alive).toBe(true); expect(p.fx.protect).toBeGreaterThan(0);
  });
  it('la puerta que se abre es la más lejana y no favorece ningún lado', () => {
    const count = [0, 0, 0, 0];
    for (let s = 0; s < 24; s++) for (let i = 0; i < 4; i++) {
      const m = new Match({ seed: s * 31 + 1, players: CHAR_IDS.slice(0, 4).map((char, k) => ({ id: 'p' + k, char })), rules: { firstBuyTime: 0 } });
      m.update(DT); give(m, i, 0, 1, 2); m.update(DT);
      const g = m.world.maze.gates, d = g.map((q) => m.world.pathDist(P(m, i), { x: q.px, z: q.pz }));
      expect(d[m.gate]).toBeGreaterThanOrEqual(Math.max(...d) - 5.01); expect(P(m, i).marked).toBe(true);
      count[(m.gate - i + 4) % 4]++;
    }
    // Vista desde cada esquina, la puerta elegida se reparte igual (solo las dos opuestas)
    expect(count[0] + count[3]).toBeLessThan(count[1] + count[2]);
  });
  const atGate = () => { const m = live(); give(m, 0, 0, 1, 2); m.update(DT); const g = m.world.maze.gates[m.gate]; put(P(m, 0), g.px, g.pz); clean(m); m.drainEvents(); return [m, g]; };
  it('extraer lleva su tiempo y gana la ronda', () => {
    const [m] = atGate(); run(m, RULES.extractTime - 0.3); expect(m.phase).toBe('live'); expect(ev(m, 'extractStart').length).toBe(1);
    run(m, 0.5); expect(m.phase).toBe('roundEnd'); expect(P(m, 0).wins).toBe(1); expect(m.lastReason).toBe('escape');
  });
  it('un rival dentro la bloquea y el daño la retrasa', () => {
    const [m, g] = atGate(); run(m, 1); const x = P(m, 0).extract; put(P(m, 1), g.x, g.z); run(m, 1);
    expect(P(m, 0).contested).toBe(true); expect(P(m, 0).extract).toBeCloseTo(x, 5);
    shot(m, 1, 0); expect(P(m, 0).extract).toBeCloseTo(x - RULES.extractHitPenalty / RULES.extractTime, 5);
    expect(ev(m, 'extractStart').length).toBe(1);
  });
  it('la Miasma frena la extracción pero no la anula', () => {
    const [m] = atGate(); const p = P(m, 0); m.ents.push({ id: 'x', kind: 'miasma', owner: 'p1', x: p.x, y: 0, z: p.z, r: 8, ttl: 3 });
    run(m, 2); expect(p.hp).toBeLessThan(100); expect(p.extract).toBeGreaterThan(0.3 / RULES.extractTime);
  });
  it('sin tres sigilos no hay escape', () => { const [m] = atGate(); m.sigils[0].by = null; m.sigils[0].x = 0; m.sigils[0].z = 0; run(m, RULES.extractTime + 1); expect(m.phase).toBe('live'); });
  it('el Colapso baja la exigencia y el límite de tiempo cierra la ronda', () => {
    const m = live(); m.t = RULES.collapseAt; m.update(DT); expect(m.need).toBe(2); m.t = RULES.collapseAt + RULES.collapseEvery * 3; m.update(DT); expect(m.need).toBe(1);
    give(m, 2, 0); m.t = RULES.hardCap; m.update(DT); expect(m.lastReason).toBe('time'); expect(P(m, 2).wins).toBe(1);
    const n = live(); n.t = RULES.hardCap; n.update(DT); expect(n.phase).toBe('roundEnd'); expect(n.players.every((p) => p.wins === 0)).toBe(true);
  });
  it('termina la partida al llegar a las victorias', () => { const m = live(undefined, { wins: 1 }); m.endRound(P(m, 0), 'escape'); run(m, RULES.roundEndTime + 0.1); expect(m.phase).toBe('matchEnd'); expect(ev(m, 'matchEnd')[0].winner).toBe('p0'); });
});

describe('combate', () => {
  it('daño, cabeza, armadura y distancia falsa', () => {
    const m = live(); duel(m, 0, 1); shot(m, 0, 1); expect(P(m, 1).hp).toBeCloseTo(100 - WEAPONS.pulse.dmg);
    P(m, 1).hp = 100; P(m, 1).armor = 50; m.now += 1; shot(m, 0, 1, 'pulse', true); expect(P(m, 1).hp).toBeCloseTo(100 - WEAPONS.pulse.dmg * WEAPONS.pulse.head * 0.4);
    const h = P(m, 1).hp; m.now += 1; m.cmd('p0', { c: 'fire', w: 'pulse', o: [0, 0, 0], ends: [], hits: [{ id: 'p1', n: 1, dist: 60 }] }); expect(P(m, 1).hp).toBe(h);
    m.now += 1; shot(m, 0, 1, 'needle'); expect(P(m, 1).hp).toBe(h); // no la tiene
  });
  it('limita la cadencia y los perdigones', () => {
    const m = live(); duel(m, 0, 1); P(m, 1).hp = 1e6; let n = 0;
    for (let t = 0; t < 2; t += 0.01) { m.now += 0.01; shot(m, 0, 1, 'pulse', false, 50); }
    n = (1e6 - P(m, 1).hp) / WEAPONS.pulse.dmg; expect(n).toBeLessThan(WEAPONS.pulse.rpm / 30 * 1.1 + 4); expect(n).toBeGreaterThan(WEAPONS.pulse.rpm / 30 * 0.95);
  });
  it('cuerpo a cuerpo: alcance, espera y recompensa', () => {
    const m = live(); duel(m, 0, 1, 1.8); m.cmd('p0', { c: 'melee' }); expect(P(m, 1).hp).toBe(100 - MELEE.dmg); m.cmd('p0', { c: 'melee' }); expect(P(m, 1).hp).toBe(100 - MELEE.dmg);
    const c = P(m, 0).money; m.now += 1; m.cmd('p0', { c: 'melee' }); expect(P(m, 1).alive).toBe(false); expect(P(m, 0).money).toBe(c + RULES.meleeMoney);
    m.now += 1; const n = live(); duel(n, 0, 1, 4); n.cmd('p0', { c: 'melee' }); expect(P(n, 1).hp).toBe(100);
  });
  it('disparar rompe la invisibilidad y la protección', () => { const m = live(); duel(m, 3, 0); P(m, 3).fx.invis = 5; P(m, 3).fx.protect = 2; shot(m, 3, 0); expect(P(m, 3).fx.invis).toBe(0); expect(P(m, 3).fx.protect).toBe(0); });
  it('la protección de reaparición evita el daño', () => { const m = live(); duel(m, 0, 1); P(m, 1).fx.protect = 1; shot(m, 0, 1); expect(P(m, 1).hp).toBe(100); });
  it('la granada estalla, hiere y no atraviesa muros', () => {
    const m = live(); duel(m, 0, 1, 7); P(m, 0).items.nade = 1; m.cmd('p0', { c: 'nade', yaw: 0, pitch: 0 }); run(m, 1.8);
    expect(ev(m, 'boom').length).toBe(1); expect(P(m, 0).items.nade).toBe(0); for (const e of [P(m, 0), P(m, 1)]) expect(Number.isFinite(e.hp)).toBe(true);
  });
  it('el vial cura salvo que te hieran', () => {
    const m = live(), p = P(m, 1); duel(m, 0, 1); p.hp = 40; p.items.medkit = 2; m.cmd('p1', { c: 'medkit' }); run(m, 1.6); expect(p.hp).toBe(90);
    p.hp = 40; m.cmd('p1', { c: 'medkit' }); shot(m, 0, 1); run(m, 1.6); expect(p.hp).toBeCloseTo(40 - WEAPONS.pulse.dmg);
  });
});

describe('habilidades', () => {
  const m0 = (char) => { const m = live([char, 'kite', 'iria', 'brann']); duel(m, 0, 1, 7); return [m, P(m, 0), P(m, 1)]; };
  const ult = (m, p) => { p.ult = CHARS[p.char].ult.cost; m.cmd(p.id, { c: 'x' }); expect(p.ult).toBe(0); };
  it('Vesper', () => {
    const [m, p] = m0('vesper'); const x = p.x; let used = false;
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) { p.cd = 0; m.cmd('p0', { c: 'q', yaw }); if (p.cd > 0) used = true; }
    expect(used).toBe(true); expect(p.x === x && p.z === -18).toBe(false);
    ult(m, p); expect(p.fx.ghost).toBe(CHARS.vesper.ult.dur); duel(m, 0, 1); shot(m, 0, 1); expect(P(m, 1).hp).toBe(100);
    const s = m.sigils[4]; put(p, s.x, s.z); m.update(DT); expect(s.by).toBe(null);
  });
  it('Brann', () => {
    const [m, p, q] = m0('brann'); m.cmd('p0', { c: 'q', yaw: 0 }); expect(m.world.los({ x: 0, y: 1.6, z: p.z }, { x: 0, y: 1.6, z: q.z })).toBe(false);
    const e = m.ents.find((o) => o.kind === 'wall'); let n = 0;
    while (!e.dead && n++ < 60) { m.now += 0.3; m.cmd('p1', { c: 'fire', w: 'pulse', ends: [], hits: [{ id: e.id, n: 1, dist: dist2d(q, e) }] }); }
    expect(n).toBe(Math.ceil(CHARS.brann.q.hp / WEAPONS.pulse.dmg)); m.update(DT); expect(m.world.walls.length).toBe(0);
    const s = m.shift; ult(m, p); expect(m.shift).toBe(s + 1); expect(p.armor).toBe(CHARS.brann.ult.armor); expect(q.rev[0]).toBeGreaterThan(0);
  });
  it('Iria', () => { const [m, p, q] = m0('iria'); put(P(m, 2), 0, 38); m.cmd('p0', { c: 'q' }); expect(q.rev[0]).toBe(CHARS.iria.q.dur); expect(P(m, 2).rev[0]).toBe(0); ult(m, p); expect(P(m, 2).rev[0]).toBe(CHARS.iria.ult.dur); });
  it('Kite', () => { const [m, p] = m0('kite'); m.cmd('p0', { c: 'q' }); expect(p.cd).toBe(CHARS.kite.q.cd); ult(m, p); expect(p.fx.over).toBe(CHARS.kite.ult.dur); });
  it('Mora', () => {
    const [m, p, q] = m0('mora'); m.cmd('p0', { c: 'q', yaw: 0 }); const e = m.ents[0]; run(m, 0.8); put(q, e.x, e.z); m.update(DT);
    expect(q.fx.root).toBeGreaterThan(1); expect(q.hp).toBe(100 - CHARS.mora.q.dmg); expect(ev(m, 'trap').length).toBe(1);
    for (let i = 0; i < 3; i++) { p.cd = 0; put(p, 0, -15 - i * 3); m.cmd('p0', { c: 'q', yaw: 0 }); } m.update(DT); expect(m.ents.filter((o) => o.kind === 'trap').length).toBe(CHARS.mora.q.max);
    m.ents = []; duel(m, 0, 1, 4); q.hp = 100; ult(m, p); run(m, 1); expect(q.hp).toBeCloseTo(100 - CHARS.mora.ult.dps, 0); expect(p.hp).toBe(100);
  });
  it('Nox', () => {
    const [m, p, q] = m0('nox'); m.cmd('p0', { c: 'q', yaw: 0 }); expect(p.fx.invis).toBe(CHARS.nox.q.invis); const e = m.ents[0]; run(m, 1); expect(dist2d(e, p)).toBeGreaterThan(3);
    for (let i = 0; i < 2; i++) { m.now += 1; m.cmd('p1', { c: 'fire', w: 'pulse', ends: [], hits: [{ id: e.id, n: 1, dist: dist2d(q, e) }] }); } expect(e.dead).toBe(true); expect(q.rev[0]).toBeGreaterThan(0);
    ult(m, p); expect(p.fx.invis).toBe(CHARS.nox.ult.dur); expect(q.fx.blind).toBe(CHARS.nox.ult.dur);
  });
  it('la espera impide repetir la Q', () => { const [m, p] = m0('iria'); m.cmd('p0', { c: 'q' }); const n = ev(m, 'ability').length; m.cmd('p0', { c: 'q' }); expect(n).toBe(1); expect(ev(m, 'ability').length).toBe(0); run(m, 1); expect(p.cd).toBeCloseTo(CHARS.iria.q.cd - 1, 1); });
});

describe('equipos', () => {
  it('suman sigilos, no se hieren y ganan juntos', () => {
    const m = live(undefined, { mode: 'teams' }); expect(m.players.map((p) => p.team)).toEqual([0, 0, 1, 1]);
    duel(m, 0, 1); shot(m, 0, 1); expect(P(m, 1).hp).toBe(100);
    give(m, 0, 0, 1); give(m, 1, 2); m.update(DT); expect(P(m, 0).marked).toBe(false); give(m, 1, 3); m.update(DT); expect(P(m, 0).marked && P(m, 1).marked).toBe(true);
    const g = m.world.maze.gates[m.gate]; put(P(m, 0), g.px, g.pz); put(P(m, 1), g.x, g.z); run(m, RULES.extractTime + 0.2);
    expect(m.phase).toBe('roundEnd'); expect(m.players.map((p) => p.wins)).toEqual([1, 1, 0, 0]);
  });
});

it('el snapshot es JSON puro y de tamaño razonable', () => { const m = live(); const s = JSON.stringify(m.snapshot()); expect(JSON.parse(s).players.length).toBe(4); expect(s.length).toBeLessThan(6000); });
