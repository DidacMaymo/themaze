// Hornea todos los sonidos. Lo ejecuta el Worker; si no hay Worker, el hilo principal a trocitos.
import { rand, finish, loud, peak, db, impulse } from './dsp.js';
import { SFX } from './sfx.js';
import { INSTR } from './instruments.js';

export const DEFS = { ...SFX, ...INSTR };
const first = ['ui_', 'fire_', 'step', 'hit', 'm_'];
const rank = (k) => { const i = first.findIndex((p) => k.startsWith(p)); return i < 0 ? first.length : i; };
export const JOBS = [['ir_corridor', 0], ['ir_hall', 0], ...Object.keys(DEFS).sort((a, b) => rank(a) - rank(b)).flatMap((k) => Array.from({ length: DEFS[k].n || 1 }, (_, i) => [k, i]))];

/** → { name, i, chs, gain }: canales con pico 0,9 y la ganancia que los deja en su `lv`. */
export function bake([name, i]) {
  if (name === 'ir_corridor') return { name, i, gain: 1, chs: impulse(1.15, { pre: 0.007 }, 11) };
  if (name === 'ir_hall') return { name, i, gain: 1, chs: impulse(2.4, { pre: 0.022, spread: 0.13, bright: 4200, dark: 650 }, 23) };
  const s = DEFS[name]; let h = i * 7919 + 17; for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  const raw = s.make(rand(h), i), chs = (Array.isArray(raw) ? raw : [raw]).map((o) => finish(o, { loop: s.loop }));
  const l = loud(chs), pk = Math.max(...chs.map(peak)) || 1, k = 0.9 / pk;
  for (const o of chs) for (let j = 0; j < o.length; j++) o[j] *= k;
  return { name, i, chs, gain: Math.min(4, db(s.lv - l) / k) };
}
