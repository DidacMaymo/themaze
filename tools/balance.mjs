// Simulador sin gráficos: bots contra bots. `node tools/balance.mjs --rounds 2000 --skill 1 --mode ffa --game maze`
// Rota combinaciones de personajes y esquinas por igual. Los intervalos (95 %) agrupan por partida,
// porque las rondas de una misma partida no son independientes (comparten economía).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { Match } from '../src/core/match.js';
import { BotBrain } from '../src/core/bots.js';
import { makeRng } from '../src/core/rng.js';
import * as CONFIG from '../src/core/config.js';
const { CHAR_IDS, CHARS, WEAPONS } = CONFIG;

const DT = 1 / 30;
const combos = [];
for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = b + 1; c < 6; c++) for (let d = c + 1; d < 6; d++) combos.push([a, b, c, d]);
const perms = [];
(function rec(l, r) { if (!r.length) perms.push(l); r.forEach((v, i) => rec([...l, v], r.filter((_, j) => j !== i))); })([], [0, 1, 2, 3]);

/** Prueba números sin tocar config.js: --set RULES.extractTime=8,CHARS.kite.q.cd=14 */
function override(list) {
  for (const it of (list || '').split(',').filter(Boolean)) {
    const [path, v] = it.split('='), ks = path.split('.'), last = ks.pop();
    const o = ks.reduce((a, k) => a[k], CONFIG);
    if (!(last in o)) throw new Error('No existe ' + path);
    o[last] = +v;
  }
}

/** Juega una partida completa y devuelve una fila por jugador y ronda. */
export function playMatch(i, { skill = 1, mode = 'ffa', game = 'classic', wins = 3, seed = 1 } = {}) {
  // Bloques de 4 partidas: los mismos cuatro personajes girando por las cuatro esquinas
  const blk = Math.floor(i / 4), combo = combos[(blk * 7) % combos.length], base = perms[(blk * 5 + Math.floor(blk / 15)) % perms.length];
  const perm = base.map((_, c) => base[(c + i) % 4]);
  const players = perm.map((k, c) => ({ id: 'p' + c, name: 'b' + c, char: CHAR_IDS[combo[k]], bot: true, skill }));
  const m = new Match({ seed: seed * 100003 + i, mode, game, players, wins, rules: { firstBuyTime: 1.5, buyTime: 1.5, roundEndTime: 0.1 } });
  const bots = players.map((p, c) => new BotBrain(m, p.id, skill, makeRng(seed * 7717 + i * 13 + c)));
  const rounds = [];
  let cur, spent, lastT = 0, ticks = 0, cpu = 0;
  const fresh = () => {
    cur = { i, rows: m.players.map((p) => ({ char: p.char, k: 0, d: 0, sig: 0, x: 0, q: 0, weapon: 'pulse', spend: 0, money: p.money, win: 0, corner: p.corner, first: 0 })), dur: 0, reason: null, firstMarked: null, wk: {} };
    spent = m.players.map((p) => p.money);
  };
  fresh();
  const row = (id) => cur.rows[id ? +id[1] : 0];
  while (m.phase !== 'matchEnd' && ticks < 30 * 60 * 90) {
    const t0 = performance.now();
    if (m.phase !== 'roundEnd') for (let b = 0; b < 4; b++) bots[(b + ticks) % 4].update(DT); // turno rotatorio: nadie dispara siempre primero
    cpu += performance.now() - t0;
    m.update(DT); ticks++;
    for (const e of m.drainEvents()) {
      if (e.t === 'round') { if (e.round > 1) fresh(); }
      else if (e.t === 'buy') { const w = WEAPONS[e.item], r = row(e.id); if (w) r.weapon = e.item; }
      else if (e.t === 'kill') { row(e.id).d++; if (e.by && e.by !== e.id) row(e.by).k++; if (e.by !== e.id && e.w) { cur.wk[e.w] = (cur.wk[e.w] || 0) + 1; } }
      else if (e.t === 'sigil') row(e.id).sig++;
      else if (e.t === 'mobDie') { cur.mobs = (cur.mobs || 0) + 1; if (e.k === 'boss') cur.boss = (cur.boss || 0) + 1; }
      else if (e.t === 'ult') row(e.id).x++;
      else if (e.t === 'ability') row(e.id).q++;
      else if (e.t === 'marked') { if (!cur.firstMarked) { cur.firstMarked = e.id; row(e.id).first = 1; } }
      else if (e.t === 'live') m.players.forEach((p, c) => { cur.rows[c].spend = spent[c] - p.money; });
      else if (e.t === 'roundEnd') {
        cur.dur = lastT; cur.reason = e.winner ? e.reason : 'empate'; cur.team = e.team;
        m.players.forEach((p, c) => { cur.rows[c].win = e.winner && p.team === e.team ? 1 : 0; });
        cur.firstWon = cur.firstMarked && m.byId.get(cur.firstMarked).team === e.team;
        rounds.push(cur);
      }
    }
    lastT = m.t;
  }
  const w1 = rounds[0]?.team, champ = m.byId.get(m.lastWinner)?.team;
  return { rounds, ticks, cpu, done: m.phase === 'matchEnd', fromBehind: w1 !== champ };
}

if (!isMainThread && workerData?.balance) {
  const { opts, shared, max } = workerData; override(opts.set);
  const next = new Int32Array(shared);
  let n = Atomics.add(next, 0, 1);
  while (Atomics.load(next, 1) < max && Date.now() < opts.deadline) {
    const r = playMatch(n, opts);
    Atomics.add(next, 1, r.rounds.length);
    parentPort.postMessage(r);
    n = Atomics.add(next, 0, 1);
  }
  parentPort.close();
}

// ---------- informe ----------
const pct = (v) => (100 * v).toFixed(1).padStart(5) + ' %';
/** Media de una proporción con error agrupado por partida. */
function ratio(byMatch) {
  let y = 0, n = 0;
  for (const [a, b] of byMatch.values()) { y += a; n += b; }
  const p = y / n; let v = 0;
  for (const [a, b] of byMatch.values()) v += (a - p * b) ** 2;
  return { p, n, ci: 1.96 * Math.sqrt(v) / n };
}
const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];

export function report(matches, opts) {
  const rounds = matches.flatMap((m) => m.rounds), fair = opts.mode === 'teams' ? 0.5 : 0.25;
  console.log(`\n${rounds.length} rondas · ${matches.length} partidas · nivel ${opts.skill} · ${opts.game} ${opts.mode} · bots ${(matches.reduce((n, m) => n + m.cpu, 0) / matches.reduce((n, m) => n + m.ticks, 0)).toFixed(3)} ms/tick (4 bots)`);
  const group = (key, filter = () => true) => {
    const g = {};
    for (const m of matches) for (const r of m.rounds) for (const p of r.rows) {
      if (!filter(p, r)) continue;
      const k = key(p), o = g[k] ||= { by: new Map(), k: 0, d: 0, sig: 0, x: 0, q: 0, spend: 0, n: 0, first: 0 };
      const c = o.by.get(r.i) || [0, 0]; c[0] += p.win; c[1]++; o.by.set(r.i, c);
      o.n++; for (const f of ['k', 'd', 'sig', 'x', 'q', 'spend', 'first']) o[f] += p[f];
    }
    return g;
  };
  console.log(`\nPersonaje   Victorias (IC 95 %)     K/D   Sigilos  Q/ronda  X/ronda  1.º marcado   (justo: ${fair * 100} %)`);
  const ch = group((p) => p.char);
  for (const id of CHAR_IDS) {
    const o = ch[id]; if (!o) continue; const r = ratio(o.by);
    console.log(`${CHARS[id].name.padEnd(10)} ${pct(r.p)} ± ${(100 * r.ci).toFixed(1)}   ${(o.k / Math.max(1, o.d)).toFixed(2).padStart(10)} ${(o.sig / o.n).toFixed(2).padStart(8)} ${(o.q / o.n).toFixed(2).padStart(8)} ${(o.x / o.n).toFixed(2).padStart(8)} ${pct(o.first / o.n).padStart(12)}`);
  }
  console.log('\nArma        Usos   Victorias (IC)      K/D   Bajas/ronda  Gasto medio  Bajas/1000 cr');
  const show = (g) => { for (const id of Object.keys(WEAPONS)) { const o = g[id]; if (!o) continue; const r = ratio(o.by); console.log(`${WEAPONS[id].name.padEnd(9)} ${String(o.n).padStart(6)}   ${pct(r.p)} ± ${(100 * r.ci).toFixed(1)}  ${(o.k / Math.max(1, o.d)).toFixed(2).padStart(6)} ${(o.k / o.n).toFixed(2).padStart(10)} ${(o.spend / o.n).toFixed(0).padStart(12)} ${(o.k / Math.max(1, o.spend) * 1000).toFixed(2).padStart(12)}`); } };
  show(group((p) => p.weapon));
  console.log('Solo jugadores que podían comprar cualquiera (≥ 2700 cr):');
  show(group((p) => p.weapon, (p) => p.money >= 2700));
  const wk = {}; for (const r of rounds) for (const k in r.wk) wk[k] = (wk[k] || 0) + r.wk[k];
  const tot = Object.values(wk).reduce((a, b) => a + b, 0);
  console.log('Bajas por causa: ' + Object.entries(wk).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / tot).toFixed(0)} %`).join(' · '));
  const d = rounds.map((r) => r.dur).sort((a, b) => a - b), n = rounds.length;
  const c = (f) => pct(rounds.filter(f).length / n).trim();
  console.log(`\nDuración: p10 ${q(d, 0.1).toFixed(0)} s · mediana ${q(d, 0.5).toFixed(0)} s · p90 ${q(d, 0.9).toFixed(0)} s`);
  console.log(`Final: escape ${c((r) => r.reason === 'escape')} · tiempo ${c((r) => r.reason === 'time')} · empate ${c((r) => r.reason === 'empate')}`);
  console.log(`Muertes por ronda: ${(rounds.reduce((a, r) => a + r.rows.reduce((x, p) => x + p.d, 0), 0) / n).toFixed(1)}`);
  console.log(`Remontada: el primer marcado NO gana ${c((r) => r.firstMarked && !r.firstWon)} · gana la partida quien perdió la 1.ª ronda ${pct(matches.filter((m) => m.fromBehind).length / matches.length).trim()}`);
  if (opts.game === 'maze') console.log(`Por ronda: ${(rounds.reduce((a, r) => a + (r.mobs || 0), 0) / n).toFixed(1)} criaturas abatidas, ${(rounds.reduce((a, r) => a + (r.boss || 0), 0) / n).toFixed(2)} jefes · rondas de más de 300 s ${c((r) => r.dur > 300)}`);
  const co = group((p) => p.corner);
  console.log('Esquinas: ' + [0, 1, 2, 3].map((i) => { const r = ratio(co[i].by); return `${(100 * r.p).toFixed(1)} ± ${(100 * r.ci).toFixed(1)}`; }).join(' · '));
  const bad = matches.filter((m) => !m.done).length; if (bad) console.log(`¡${bad} partidas sin terminar!`);
}

if (isMainThread && process.argv[1]?.endsWith('balance.mjs')) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
  const opts = { skill: +arg('skill', 1), mode: arg('mode', 'ffa'), game: arg('game', 'classic'), wins: +arg('wins', 3), seed: +arg('seed', 1), set: arg('set', ''), deadline: Date.now() + arg('seconds', 75) * 1000 };
  override(opts.set);
  const max = +arg('rounds', 2000), n = +arg('workers', Math.max(1, os.cpus().length - 2));
  const shared = new SharedArrayBuffer(8), out = [], t0 = Date.now();
  await Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { balance: true, opts, shared, max } });
    w.on('message', (r) => out.push(r)); w.on('error', no); w.on('exit', ok);
  })));
  report(out, opts);
  console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s, ${n} hilos)`);
}
