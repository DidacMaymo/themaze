// Síntesis fuera de tiempo real: funciones puras que escriben en Float32Array. Sin WebAudio, así se prueba también en Node.
export const SR = 44100;
const TAU = Math.PI * 2;
export const db = (x) => 10 ** (x / 20);
export const toDb = (x) => 20 * Math.log10(Math.max(1e-9, x));
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const buf = (secs) => new Float32Array(Math.ceil(secs * SR));
export const rand = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Parámetro: número · [a,b] barrido exponencial en la duración · [a,b,tau] caída hacia b · función(t)
const par = (p, d) => typeof p === 'number' ? () => p : typeof p === 'function' ? p
  : p.length === 2 ? (t) => p[0] * (p[1] / p[0]) ** Math.min(1, t / d) : (t) => p[1] + (p[0] - p[1]) * Math.exp(-t / p[2]);

const makeSvf = (mode, q) => {
  let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0; const k = 1 / q;
  return {
    set(f) { const g = Math.tan(Math.PI * Math.min(0.45, Math.max(10, f) / SR)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; },
    run(x) {
      const v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      return mode === 0 ? v2 : mode === 1 ? x - k * v1 - v2 : k * v1;
    },
  };
};
const blep = (p, d) => { if (p < d) { p /= d; return p + p - p * p - 1; } if (p > 1 - d) { p = (p - 1) / d; return p * p + p + p + 1; } return 0; };

/** Suma una capa a `o`. w: sin|tri|saw|sq|noise. t inicio, d duración, a ataque, h meseta, r caída (−60 dB), g nivel.
 *  f, lp, hp, bp: parámetros con barrido. fm {r,i,k}. am {f,d}. gr {rate,d}: granos aleatorios (roce). dr: saturación. */
export function add(o, p) {
  const { t = 0, d = 0.3, a = 0.002, h = 0, g = 1, w = 'noise', q = 0.8, fm, am, gr, dr, vib, rng = Math.random } = p, r = p.r ?? d;
  const i0 = Math.round(t * SR), n = Math.min(Math.round(d * SR), o.length - i0);
  if (n <= 0) return o;
  const F = par(p.f ?? 440, d), filt = [];
  for (const [i, key] of ['lp', 'hp', 'bp'].entries()) if (p[key]) filt.push([makeSvf(i, key === 'bp' ? p.bq ?? q : q), par(p[key], d)]);
  const na = Math.max(1, a * SR), nh = na + h * SR, k = Math.exp(-6.908 / (r * SR)), nf = Math.min(n * 0.3, 0.012 * SR);
  let ph = rng(), ph2 = 0, e = 1, inc = 0, idx = 0, amp = 1, gv = 1, gt = 1, gn = 0;
  for (let i = 0; i < n; i++) {
    if (!(i & 15)) {
      const tt = i / SR;
      inc = F(tt) / SR; if (vib) inc *= 1 + vib.d * Math.sin(TAU * vib.f * tt);
      for (const [s, fn] of filt) s.set(fn(tt));
      if (fm) idx = fm.i * Math.exp(-tt / (fm.k ?? 1e9));
      if (am) amp = 1 - am.d * (0.5 - 0.5 * Math.cos(TAU * par(am.f, d)(tt)));
      if (gr) { if (i >= gn) { gn = i + SR / gr.rate * (0.4 + rng() * 1.2); gt = 1 - gr.d + gr.d * rng() ** 2 * 1.6; } gv += (gt - gv) * 0.12; }
    }
    let x;
    ph += inc; ph -= Math.floor(ph);
    if (w === 'noise') x = rng() * 2 - 1;
    else if (w === 'sin') { if (fm) { ph2 += inc * fm.r; ph2 -= Math.floor(ph2); } x = Math.sin(TAU * ph + (fm ? idx * Math.sin(TAU * ph2) : 0)); }
    else if (w === 'saw') x = 2 * ph - 1 - blep(ph, inc);
    else if (w === 'sq') { let p2 = ph + 0.5; if (p2 >= 1) p2--; x = (ph < 0.5 ? 1 : -1) + blep(ph, inc) - blep(p2, inc); }
    else x = 4 * Math.abs(ph - 0.5) - 1;
    for (const [s] of filt) x = s.run(x);
    if (i > nh) e *= k;
    x *= g * amp * gv * e * (i < na ? i / na : 1) * (i > n - nf ? (n - i) / nf : 1);
    o[i0 + i] += dr ? Math.tanh(x * dr) / dr ** 0.5 : x;
  }
  return o;
}

/** Paso bajo con barrido sobre un búfer entero. */
export function sweep(o, fn, q = 0.8) { const s = makeSvf(0, q); for (let i = 0; i < o.length; i++) { if (!(i & 15)) s.set(fn(i / SR)); o[i] = s.run(o[i]); } return o; }

/** Cuerpo resonante (piedra, metal, campana): parciales [ratio, nivel, caída]. */
export function modal(o, { t = 0, f, parts, g = 1, a = 0.0008 }) {
  for (const [ra, ga, de] of parts) {
    if (f * ra > SR * 0.45) continue;
    const i0 = Math.round(t * SR), n = Math.min(Math.round(de * SR), o.length - i0), w = TAU * f * ra / SR;
    const k = Math.exp(-6.908 / (de * SR)), c = 2 * Math.cos(w); let y1 = 0, y2 = -Math.sin(w), e = g * ga; const na = a * SR + 1;
    for (let i = 0; i < n; i++) { o[i0 + i] += y1 * e * Math.min(1, i / na); e *= k; const y = c * y1 - y2; y2 = y1; y1 = y; }
  }
  return o;
}
export const STONE = [[1, 1, 0.16], [1.72, 0.7, 0.11], [2.63, 0.45, 0.08], [3.9, 0.3, 0.05], [5.7, 0.15, 0.03]];
export const METAL = [[1, 1, 0.5], [1.48, 0.7, 0.4], [2.09, 0.6, 0.34], [2.95, 0.5, 0.26], [4.17, 0.4, 0.18], [5.43, 0.25, 0.12]];
export const BELL = [[0.5, 0.5, 3], [1, 1, 2.6], [1.19, 0.5, 2], [1.5, 0.35, 1.7], [2, 0.55, 1.4], [2.74, 0.3, 1], [3.76, 0.18, 0.6], [5.4, 0.1, 0.35]];
export const GLASS = [[1, 1, 0.9], [2.32, 0.5, 0.6], [4.25, 0.25, 0.35], [6.63, 0.12, 0.2]];

/** Cuerda pulsada (Karplus-Strong) con caja de resonancia. */
export function pluck(o, { t = 0, f, g = 1, bright = 0.55, sus = 0.996, rng }) {
  const i0 = Math.round(t * SR), n = o.length - i0, P = SR / f - 0.5, N = Math.floor(P), fr = P - N, d = new Float32Array(N + 2);
  let lp = 0; for (let i = 0; i < N; i++) { lp += (rng() * 2 - 1 - lp) * bright; d[i] = lp; }
  const pk = Math.floor(N * 0.18), src = d.slice(); for (let i = 0; i < N; i++) d[i] -= src[(i + N - pk) % N]; // punto de pulsación
  const body = makeSvf(2, 1.4), body2 = makeSvf(2, 2); body.set(240); body2.set(620);
  const L = N + 1, line = d; let w = N, prev = 0;
  for (let i = 0; i < n; i++) {
    const a = line[(w - N + L) % L], b = line[(w - N - 1 + 2 * L) % L], x = a + (b - a) * fr;
    line[w % L] = (x * 0.52 + prev * 0.48) * sus; prev = x; w = (w + 1) % L;
    o[i0 + i] += g * (x * 0.7 + body.run(x) * 0.9 + body2.run(x) * 0.5);
  }
  return o;
}

/** Primeras reflexiones: copias retardadas y cada vez más oscuras. */
export function slap(o, taps, dark = 0.35) {
  const s = o.slice(); let acc = 0;
  for (const [sec, g] of taps) { const k = Math.round(sec * SR); acc = 0; for (let i = k; i < o.length; i++) { acc += (s[i - k] - acc) * dark; o[i] += acc * g; } }
  return o;
}
export const drive = (o, k) => { const n = Math.tanh(k); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k) / n; return o; };
export const reverse = (o) => o.reverse();
export const peak = (o) => { let m = 0; for (let i = 0; i < o.length; i++) { const v = Math.abs(o[i]); if (v > m) m = v; } return m; };

/** Quita continua y subgraves inútiles, funde el final y normaliza el pico. */
export function finish(o, { hp = 28, fade = 0.08, loop = 0 } = {}) {
  let x1 = 0, y1 = 0; const k = Math.exp(-TAU * hp / SR);
  for (let i = 0; i < o.length; i++) { const y = k * (y1 + o[i] - x1); x1 = o[i]; y1 = y; o[i] = y; }
  if (loop) { // bucle sin costura: la cola sobrante se funde con el principio
    const n = Math.round(loop * SR), x = o.length - n;
    for (let i = 0; i < x; i++) { const m = i / x; o[i] = o[i] * Math.sqrt(m) + o[n + i] * Math.sqrt(1 - m); }
    o = o.slice(0, n);
  } else { const n = Math.min(o.length * 0.5, fade * SR); for (let i = 0; i < n; i++) o[o.length - 1 - i] *= i / n; }
  return o;
}

/** Sonoridad aproximada: RMS máximo en ventanas de 100 ms con ponderación tipo K (graves pesan menos). dB. */
export function loud(chs) {
  const n = chs[0].length, W = Math.round(SR * 0.1), H = W >> 1, acc = new Float64Array(Math.ceil(n / H) + 1);
  for (const o of chs) { const hp = makeSvf(1, 0.7), sh = makeSvf(1, 0.7); hp.set(90); sh.set(1800); for (let i = 0; i < n; i++) { const x = o[i], y = hp.run(x) + 0.55 * sh.run(x); acc[(i / H) | 0] += y * y; } }
  let m = 0; for (let i = 0; i < acc.length - 1; i++) m = Math.max(m, acc[i] + acc[i + 1]);
  return 10 * Math.log10(m / W / chs.length + 1e-12);
}

/** Respuesta de impulso de piedra: reflexiones discretas + cola difusa que se oscurece. */
export function impulse(secs, { pre = 0.006, early = 14, bright = 5200, dark = 900, spread = 0.07 }, seed) {
  return [0, 1].map((c) => {
    const r = rand(seed + c * 77), o = buf(secs + pre), i0 = Math.round(pre * SR);
    let lp = 0;
    for (let i = i0; i < o.length; i++) {
      const t = (i - i0) / SR, fc = dark + (bright - dark) * Math.exp(-t / (secs * 0.22)), k = 1 - Math.exp(-TAU * fc / SR);
      lp += ((r() * 2 - 1) - lp) * k;
      o[i] = lp * Math.exp(-6.908 * t / secs) * Math.min(1, t / 0.02) * 0.5 / Math.sqrt(k);
    }
    for (let e = 0; e < early; e++) { const t = pre + spread * ((e + r()) / early) ** 1.3; o[Math.round(t * SR)] += (r() > 0.5 ? 1 : -1) * 1.1 * Math.exp(-t * 22); }
    finish(o, { hp: 120 });
    let s = 0; for (const x of o) s += x * x; s = 1 / Math.sqrt(s);
    for (let i = 0; i < o.length; i++) o[i] *= s;
    return o;
  });
}
