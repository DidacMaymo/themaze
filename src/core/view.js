// Preguntas sobre un snapshot que comparten render, HUD, audio, bots y disparo local.
import { TEAM_COLORS, CHARS, MOBS, RULES, MAZE, VIGIL } from './config.js';

export const DUO_COLORS = ['#35d0ba', '#ff5470'];
export const DUO_NAMES = ['Equipo Marea', 'Equipo Brasa'];
export const playerColor = (S, p) => (S.mode === 'teams' ? DUO_COLORS[p.team] : TEAM_COLORS[p.corner]);
export const playerById = (S, id) => S.players.find((p) => p.id === id);
export const isEnemy = (a, b) => a.team !== b.team;
/** Sigilos que cuentan para escapar (en equipos, los del equipo). */
export const poolOf = (S, p) => S.players.reduce((n, o) => n + (o.team === p.team ? o.sigils : 0), 0);

/** Lo que se puede acertar a tiros además de los muros. */
export function shotTargets(S, me) {
  const out = [];
  for (const p of S.players) if (p.alive && p.id !== me.id && isEnemy(p, me) && !(p.fx.ghost > 0)) out.push({ id: p.id, x: p.x, y: p.y, z: p.z, low: p.low });
  for (const m of S.mobs) if (m.on) out.push({ id: m.id, x: m.x, y: 0, z: m.z, r: MOBS[m.k].r, h: MOBS[m.k].h, headAt: MOBS[m.k].head });
  for (const e of S.ents) {
    const o = playerById(S, e.owner);
    if (!o || o.team === me.team) continue;
    if (e.kind === 'decoy') out.push({ id: e.id, x: e.x, y: 0, z: e.z });
    if (e.kind === 'trap') out.push({ id: e.id, x: e.x, y: 0, z: e.z, r: 0.55, h: 0.4 });
  }
  return out;
}

/** ¿Sabe `me` dónde está `p` ahora? (compañero, revelado, marcado, o a la vista). Rige minimapa y siluetas. */
export function knows(S, world, me, p) {
  if (p.team === me.team) return true;
  if (!p.alive) return false;
  if (p.rev[me.team] > 0 || p.marked) return true;
  if (p.fx.invis > 0) return false;
  return me.alive && world.los({ x: me.x, y: me.y + 1.6, z: me.z }, { x: p.x, y: p.y + 1.2, z: p.z });
}
/** A través de muros (silueta): solo revelados y marcados. */
export const throughWalls = (me, p) => p.alive && p.team !== me.team && (p.rev[me.team] > 0 || p.marked);

/** Objetivo del Hilo de Ariadna / Omnisciencia: {x,z} o null. */
export function objective(S, world, me) {
  if (S.game === 'vigil') return null;
  if (S.game === 'maze') return world.maze.gates[0];
  if (S.gate >= 0 && poolOf(S, me) >= S.need && me.sigils > 0) return world.maze.gates[S.gate];
  let best = null, bd = 1e9;
  for (const s of S.sigils) if (!s.by) { const d = world.pathDist(me, s); if (d < bd) { bd = d; best = s; } }
  return best || (S.gate >= 0 ? world.maze.gates[S.gate] : S.players.filter((p) => p.team !== me.team && p.marked)[0] || null);
}
/** ¿Se le dibuja el camino a `me`? */
const MAZE_RULES = { ...RULES, ...MAZE.rules }, VIGIL_RULES = { ...RULES, ...VIGIL.rules };
/** Tiempos y reglas del juego en marcha. */
export const rulesOf = (S) => (S.game === 'vigil' ? VIGIL_RULES : S.game === 'maze' ? MAZE_RULES : RULES);
export const hasThread = (S, me) => me.fx.thread > 0 || (S.game === 'classic' && (me.fx.omni > 0 || !!me.items.compass));
export const ultReady = (p) => p.ult >= CHARS[p.char].ult.cost;
