import { describe, it, expect } from 'vitest';
import { Match } from '../../src/core/match.js';
import { BotBrain } from '../../src/core/bots.js';
import { CHAR_IDS, MOVE, CHARS } from '../../src/core/config.js';

const DT = 1 / 30;
function play(seed, { mode = 'ffa', skill = 1, wins = 2 } = {}) {
  const players = [0, 1, 2, 3].map((i) => ({ id: 'p' + i, name: 'B' + i, char: CHAR_IDS[(seed + i) % 6], bot: true, skill }));
  const m = new Match({ seed, mode, players, wins, rules: { firstBuyTime: 2, buyTime: 2, roundEndTime: 0.2 } });
  const bots = players.map((p) => new BotBrain(m, p.id, skill));
  const still = m.players.map(() => ({ x: 0, z: 0, t: 0, seq: -1 }));
  const out = { m, stuck: 0, jump: 0, used: new Set(), ticks: 0, ms: 0, ff: 0, buys: new Set() };
  while (m.phase !== 'matchEnd' && out.ticks < 30 * 60 * 40) {
    const was = m.players.map((p) => ({ x: p.x, z: p.z, seq: p.spawnSeq })), t0 = performance.now();
    if (m.phase !== 'roundEnd') bots.forEach((b) => b.update(DT));
    out.ms += performance.now() - t0; m.update(DT); out.ticks++;
    const phased = new Set();
    for (const e of m.drainEvents()) {
      if (e.t === 'ability' || e.t === 'ult') { out.used.add(e.char + (e.t === 'ult' ? 'X' : 'Q')); if (e.char === 'vesper' || e.char === 'brann') m.players.forEach((p) => phased.add(p.id)); }
      if (e.t === 'buy') out.buys.add(e.item);
      if (e.t === 'hit' && e.by && e.by !== e.id && m.byId.get(e.by).team === m.byId.get(e.id).team) out.ff++;
    }
    if (m.phase !== 'live') { still.forEach((s) => { s.t = 0; }); continue; }
    m.players.forEach((p, i) => {
      const s = still[i];
      if (!p.alive || p.spawnSeq !== s.seq || Math.hypot(p.x - s.x, p.z - s.z) > 1) Object.assign(s, { x: p.x, z: p.z, t: 0, seq: p.spawnSeq }); else s.t += DT;
      out.stuck = Math.max(out.stuck, s.t);
      if (p.alive && p.spawnSeq === was[i].seq && !phased.has(p.id)) out.jump = Math.max(out.jump, Math.hypot(p.x - was[i].x, p.z - was[i].z));
    });
  }
  return out;
}

describe('bots', () => {
  const runs = [];
  for (const [seed, o] of [[1, {}], [2, { skill: 0, wins: 1 }], [3, { skill: 2 }], [4, { wins: 1 }], [5, { mode: 'teams' }], [6, { mode: 'teams', skill: 2, wins: 1 }]]) it(`juegan la partida entera: semilla ${seed} ${JSON.stringify(o)}`, () => {
    const r = play(seed, o); runs.push(r);
    expect(r.m.phase).toBe('matchEnd');
    expect(r.stuck).toBeLessThan(8);
    expect(r.jump).toBeLessThan(CHARS.kite.q.dist / CHARS.kite.q.time * DT + MOVE.speed * DT + 0.8); // nadie se teletransporta
    expect(r.ff).toBe(0);
  }, 60000);
  it('todas las habilidades se usan y se compra variado', () => {
    const used = new Set(runs.flatMap((r) => [...r.used])), buys = new Set(runs.flatMap((r) => [...r.buys]));
    expect(used.size).toBe(12); expect(buys.size).toBeGreaterThanOrEqual(7);
  });
  it('cuatro bots cuestan menos de 2 ms por tick', () => { expect(runs.reduce((n, r) => n + r.ms, 0) / runs.reduce((n, r) => n + r.ticks, 0)).toBeLessThan(2); });
  it('la misma semilla da la misma partida', () => { const f = (r) => r.m.players.map((p) => [p.wins, p.stats.k, p.stats.d, p.money]); expect(f(play(9, { wins: 1 }))).toEqual(f(play(9, { wins: 1 }))); }, 60000);
});
