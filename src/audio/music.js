// Banda sonora adaptativa y generativa. Re frigio dominante / doble armónico (Re Mi♭ Fa♯ Sol La Si♭ Do♯).
// Compone compás a compás; los cambios de estado entran siempre en el siguiente compás.
import { db } from './dsp.js';
import { lyreFor } from './instruments.js';

const SCALE = [0, 1, 4, 5, 7, 8, 11];
const deg = (d, base = 62) => base + 12 * Math.floor(d / 7) + SCALE[((d % 7) + 7) % 7];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;

// Tema del laberinto: [semicorchea, grado]. Llamada (La Si♭ La Fa♯) y respuesta (Sol Fa♯ Mi♭ Re)
const CALL = [[0, 4], [3, 5], [6, 4], [12, 2]], REPLY = [[0, 3], [3, 2], [6, 1], [8, 0]], TURN = [[0, 0], [2, 1], [4, 2], [10, 1], [12, 0]];
const VARY = [
  (m) => m,
  (m) => m.map(([t, d]) => [t, d - 1]),
  (m) => m.map(([t, d]) => [t, d + 2]),
  (m) => m.filter((_, i) => i !== 1),
  (m) => m.map(([t, d], i) => [t, i === m.length - 1 ? d + 7 : d]),
  (m) => m.map(([t, d], i) => [t, m[m.length - 1 - i][1]]),
  (m) => m.slice(0, 2),
];
// Progresiones de raíces (semitonos sobre Re), dos compases por acorde
const PROG = [[0, 0, 1, 0], [0, 5, 1, 0], [0, 8, 1, 0], [0, 0, 5, 1], [0, 1, 8, 1]];
const FIFTH = { 0: 7, 1: 7, 5: 7, 8: 4 }; // Si♭ con Re: la quinta (Fa) no está en la escala

const STATES = {
  menu: { bpm: 72, lv: 8, lyre: 0.95, choir: -7, drone: -3, sub: -6, perc: [{ m_taiko: ['x...............', 'x.........x.....'], v: -9 }], restBars: 0 },
  lobby: { bpm: 92, lv: 6, lyre: 0.7, drone: -5, bass: ['x.....x...x.....', 'x..x......x..x..'], perc: [{ m_dum: ['x.....x...x.....', 'x..x..x...x.....'], v: -4 }, { m_tek: ['....x.......x.x.', '...x....x..x....'], v: -8 }, { m_shaker: ['x.x.x.x.x.x.x.x.'], v: -8 }] },
  buy: { bpm: 96, lv: 4, lyre: 0.35, drone: -4, bass: ['x.x.x.x.x.x.x.x.', 'x..x..x.x..x..x.'], perc: [{ m_ka: ['x...x...x...x...'], v: -8 }, { m_dum: ['x.........x.....', 'x......x..x.....'], v: -4 }, { m_shaker: ['..x...x...x...x.'], v: -8 }] },
  explore: { bpm: 80, lv: 2, lyre: 0.4, drone: -4, sub: -5, breathe: true, perc: [{ m_dum: ['x.........x.....', 'x...............', 'x..x............'], v: -7 }, { m_tek: ['................', '..........x..x..', '......x.........'], v: -14 }] },
  tension: { bpm: 104, lv: 3, lyre: 0.3, drone: -4, sub: -7, bass: ['x..x..x.x..x..x.', 'x..x..x...x...x.'], perc: [{ m_taiko: ['x..x..x.........', 'x.....x...x.....'], v: -7 }, { m_tek: ['....x..x....x.x.', '..x...x...x..x..'], v: -9 }, { m_shaker: ['x.xxx.xxx.xxx.xx'], v: -9 }] },
  chase: { bpm: 134, lv: 4.5, lyre: 0, ost: 0.7, drone: -5, bass: ['x.xxx.xxx.xxx.xx', 'xx.xx.x.xx.xx.x.'], perc: [{ m_taiko: ['x..x..x.x..x..x.', 'x..x..x.x.x.x...'], v: -5 }, { m_tek: ['..x.x..x..x.x.xx', '....x.x.....x.x.'], v: -8 }, { m_shaker: ['xxxxxxxxxxxxxxxx'], v: -9 }] },
  extract: { bpm: 140, lv: 5, climb: true, ost: 1, choir: -6, drone: -6, bass: ['x.xxx.xxx.xxx.xx'], perc: [{ m_taiko: ['x..x..x.x..x..x.', 'x.x.x.x.x.x.xxxx'], v: -4 }, { m_ka: ['x.x.x.x.x.x.x.x.'], v: -9 }, { m_shaker: ['xxxxxxxxxxxxxxxx'], v: -9 }] },
  collapse: { bpm: 112, lv: 3, lyre: 0.2, drone: -2, choir: -5, sub: -6, gong: true, bass: ['x...x...x...x.x.', 'x..x..x.x..x..x.'], perc: [{ m_taiko: ['x...x..xx...x.x.', 'x..xx...x..xx.x.'], v: -3 }, { m_dum: ['..x...x...x..xx.'], v: -7 }, { m_ka: ['....x.......x...'], v: -7 }] },
  victory: { bpm: 90, lv: 7, bright: true, arp: true, lyre: 0.5, choir: -3, drone: -6, sub: -7, perc: [{ m_taiko: ['x.....x.x.......'], v: -5 }, { m_shaker: ['x.x.x.x.x.x.x.x.'], v: -9 }] },
  defeat: { bpm: 62, lv: 6, lament: true, drone: -3, sub: -6, perc: [{ m_taiko: ['x...............'], v: -10 }] },
};
export const MUSIC_STATES = Object.keys(STATES);

export class Music {
  /** eng: Engine. Todo lo que suena son búferes del banco; aquí no hay osciladores. */
  constructor(eng) { this.eng = eng; this.ctx = eng.ctx; this.want = null; this.cur = null; this.queue = []; this.nextBar = 0; this.paused = false; this.total = 0; }

  setState(s) { this.want = STATES[s] ? s : null; }
  get state() { return this.cur; }

  pause() { if (this.paused) return; this.paused = true; this.closeSection(this.ctx.currentTime, 0.15); this.queue = []; this.cur = null; }
  resume() { this.paused = false; }

  closeSection(t, tau = 0.5) {
    const s = this.sec; this.sec = null;
    if (!s) return;
    for (const n of [s.out, s.send]) { n.gain.setValueAtTime(n.gain.value, t); n.gain.setTargetAtTime(0, t, tau); }
    for (const x of s.long) try { x.stop(t + tau * 7); } catch { /* */ }
    this.eng.track([s.out, s.send], t + tau * 7 + 0.5);
  }
  openSection(t, name) {
    const g = this.ctx.createGain(), send = this.ctx.createGain(), k = db(STATES[name].lv - 1);
    g.gain.value = 0; send.gain.value = 0; // entra ya sonando: solo evita el clic
    g.gain.setValueAtTime(0, t - 0.01 > 0 ? t - 0.01 : 0); g.gain.linearRampToValueAtTime(k, t + 0.03); send.gain.setValueAtTime(0.3 * k, t);
    g.connect(this.eng.music); send.connect(this.eng.musicSend);
    this.sec = { out: g, send, long: [], bar: 0 }; this.cur = name;
  }

  /** Programa todo lo que empieza antes de `until`. Con OfflineAudioContext se llama una vez con la duración total. */
  pump(until) {
    if (this.paused) return;
    const now = this.ctx.currentTime;
    if (this.nextBar < now) { this.nextBar = now + 0.06; this.queue = this.queue.filter((q) => q.t > now); } // tirón largo: seguir sin ráfaga
    while (this.nextBar < until) {
      this.flush(this.nextBar);
      if (this.want !== this.cur) { this.closeSection(this.nextBar); if (this.want) this.openSection(this.nextBar, this.want); else this.cur = null; }
      if (!this.cur) break;
      this.compose(this.nextBar);
      this.nextBar += 240 / STATES[this.cur].bpm;
    }
    this.flush(until);
  }
  flush(until) { this.queue.sort((a, b) => a.t - b.t); while (this.queue.length && this.queue[0].t < until) this.note(this.queue.shift()); }

  note({ t, inst, midi, v = 0, pan = 0, len, a = 0.4, rel = 0.6, send = 0, sec }) {
    const hit = this.eng.bank.get(inst);
    if (!hit || !sec) return;
    const { ctx } = this, { b, gain, def } = hit, s = ctx.createBufferSource(), g = ctx.createGain(), k = gain * db(v), nodes = [s, g];
    t = Math.max(t, ctx.currentTime);
    s.buffer = b; s.playbackRate.value = (midi !== undefined && def.root ? 2 ** ((midi - def.root) / 12) : 1) * (1 + (Math.random() * 2 - 1) * (def.pv || 0));
    s.connect(g); let out = g, end;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; nodes.push(p); }
    out.connect(sec.out); if (send) { const w = ctx.createGain(); w.gain.value = send; out.connect(w); w.connect(sec.send); nodes.push(w); }
    if (def.loop) {
      s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + a); g.gain.setValueAtTime(k, t + Math.max(a, len)); g.gain.linearRampToValueAtTime(0, t + Math.max(a, len) + rel);
      end = t + Math.max(a, len) + rel + 0.02; s.start(t, Math.random() * b.duration); s.stop(end); sec.long = sec.long.filter((x) => x.fin > ctx.currentTime); s.fin = end; sec.long.push(s);
    } else { g.gain.value = k; s.start(t); end = t + b.duration / s.playbackRate.value; if (len) { g.gain.setValueAtTime(k, t + len); g.gain.setTargetAtTime(0, t + len, 0.05); s.stop(t + len + 0.4); end = t + len + 0.4; } }
    this.eng.track(nodes, end + 0.1);
  }

  compose(t0) {
    const S = STATES[this.cur], sec = this.sec, b = sec.bar++, step = 15 / S.bpm, barLen = 16 * step, in8 = b % 8;
    const put = (inst, at, o = {}) => this.queue.push({ t: t0 + at * step + (o.hum ?? 0.006) * Math.random(), inst, sec, ...o });
    const lyre = (at, d, v = 0, o = {}) => { const m = typeof d === 'number' ? deg(d) + (o.tr || 0) : d.m; put('m_lyre' + lyreFor(m), at, { midi: m, v: v + Math.random() * 2, pan: o.pan ?? (Math.random() - 0.5) * 0.7, send: 0.55, len: o.len }); };

    if (in8 === 0) { // cada ocho compases se decide una frase nueva
      this.total++;
      const quiet = S.breathe && b > 0 && (sec.quiet ? false : chance(0.45)); // respiro: solo bordón
      sec.quiet = quiet; sec.prog = S.bright ? [0, 5, 7, 0] : S.lament ? [0, 1, 0, 8] : b === 0 ? PROG[0] : pick(PROG);
      sec.pat = S.perc.map((p) => { const k = Object.keys(p)[0]; return { inst: k, v: p.v, s: pick(p[k]), alt: pick(p[k]) }; });
      sec.bass = S.bass && pick(S.bass);
      let i; do { i = Math.floor(Math.random() * VARY.length); } while (i === this.lastVar && VARY.length > 1);
      this.lastVar = i; sec.vary = b === 0 ? VARY[0] : VARY[i];
      sec.melody = !quiet && S.lyre && (b === 0 && !S.breathe ? true : chance(S.lyre)); sec.oct = chance(0.25) ? 7 : 0; sec.drop = b > 0 ? pick([-1, -1, 0, 1, 2]) : -1;
      sec.ost = pick([[0, 1, 0, 4, 0, 1, 2, 1], [0, 0, 1, 0, 0, 2, 1, 0], [4, 5, 4, 2, 4, 2, 1, 0]]);
    }
    let root = sec.prog[(in8 >> 1) % 4];
    if (S.climb) root = SCALE[Math.min(6, b >> 1)]; // extracción: la armonía sube sin parar
    const D = 38 + root, fifth = S.bright ? 7 : FIFTH[root] ?? 7;

    // Bordón, coro y subgrave: un acorde cada dos compases
    if (b % 2 === 0) {
      const len = barLen * 2 - 0.1, slow = Math.min(1.6, barLen * 0.5), pad = (inst, midi, v, pan, send = 0.4) => put(inst, 0, { midi, v, pan, len, a: b === 0 ? 0.5 : slow, rel: slow, send, hum: 0 });
      if (S.drone !== undefined) { pad('m_drone', D, S.drone, -0.15); pad('m_drone', D + fifth, S.drone - 5, 0.25); if (this.cur === 'chase' || this.cur === 'tension') pad('m_drone', D + 13, S.drone - 11, 0.4); }
      if (S.choir !== undefined) { pad('m_choir', D + 12, S.choir, -0.3, 0.8); pad('m_choir', D + 12 + fifth, S.choir - 2, 0.3, 0.8); if (S.bright) pad('m_choir', D + 24 + (root === 0 ? 4 : root === 5 ? 4 : 4) - 12, S.choir - 3, 0, 0.8); else if (this.cur === 'collapse' || this.cur === 'extract') pad('m_choir', D + 13, S.choir - 8, 0.1, 0.8); }
      if (S.sub !== undefined && (!sec.quiet || in8 < 4)) pad('m_sub', 26 + (root > 6 ? root - 12 : root), S.sub - 3, 0, 0);
    }
    if (b === 0 && !['explore', 'defeat', 'lobby'].includes(this.cur)) put('m_taiko', 0, { v: -1, send: 0.5 });
    if (S.gong && b % 4 === 0) put('m_gong', 0, { v: b % 8 ? -7 : -2, send: 0.4 });
    if (in8 === 7 && !sec.quiet && ['tension', 'chase', 'collapse', 'extract'].includes(this.cur)) this.queue.push({ t: Math.max(t0, t0 + barLen - 3.4), inst: 'm_rise', sec, v: -7, send: 0.2 });

    // Percusión: patrón, variante en compases impares, capa que descansa y redoble al final de la frase
    if (!sec.quiet) sec.pat.forEach((p, i) => {
      if (i === sec.drop || (this.cur === 'menu' && b < 2) || (S.breathe && (b < 2 || in8 >= 6))) return;
      const s = b % 4 === 3 ? p.alt : p.s;
      for (let k = 0; k < 16; k++) if (s[k] === 'x') put(p.inst, k, { v: p.v - (k % 4 ? 3.5 : 0) - Math.random() * 2.5, pan: p.inst === 'm_shaker' ? 0.35 : p.inst === 'm_tek' ? -0.3 : p.inst === 'm_ka' ? 0.25 : 0, send: 0.28 });
    });
    if (in8 === 7 && !sec.quiet && !S.breathe && !S.lament && this.cur !== 'menu') for (let k = 0; k < 4; k++) put(k % 2 ? 'm_dum' : 'm_taiko', 12 + k, { v: -10 + k * 2, send: 0.3 });
    if (sec.bass) for (let k = 0; k < 16; k++) if (sec.bass[k] === 'x') put('m_bass', k, { midi: D + (k === 14 && chance(0.5) ? 1 : k === 6 && chance(0.25) ? 12 : 0), v: (S.bpm > 120 ? -6 : -5) - (k % 4 ? 3 : 0), len: step * 1.5, hum: 0.002 });

    // Lira
    if (sec.melody && !S.lament) {
      const m = in8 === 0 ? CALL : in8 === 1 ? REPLY : in8 === 4 ? sec.vary(CALL) : in8 === 5 ? sec.vary(REPLY) : in8 === 7 && chance(0.35) ? TURN : null;
      if (m) m.forEach(([k, d], i) => { lyre(k, d + sec.oct, i ? -2 : 0); if (i === 0 && chance(0.6)) lyre(k, { m: 50 + root }, -5); if (chance(0.12)) lyre(k - 0.5 < 0 ? 0.5 : k - 0.5, d + sec.oct + 1, -9); });
      else if ((in8 === 2 || in8 === 6) && chance(0.6)) lyre(0, sec.oct + pick([0, 4, 0, 2]), -6); // eco lejano
    }
    if (S.lament) { const L = [[[0, 4], [8, 3]], [[0, 2]], [[0, 1], [6, 2], [8, 1]], [[0, 0]]][b % 4]; if (b % 8 < 4 || chance(0.5)) for (const [k, d] of L) lyre(k, d, -2); if (b % 4 === 0) lyre(0, { m: 50 + root }, -6); }
    if (S.ost && chance(S.ost)) sec.ost.forEach((d, i) => { if (!chance(0.12)) lyre(i * 2, S.climb ? d + Math.min(6, b >> 1) : d, -6 - (i % 4 ? 2 : 0), { len: step * 2.2, pan: i % 2 ? 0.45 : -0.45 }); });
    if (S.arp) { const ch = [0, 7, 12, 16, 19, 16, 12, 7].map((x) => 50 + root + x); ch.forEach((m, i) => lyre(i * 2, { m }, -6)); if (in8 % 4 === 0) put('m_bell', 0, { midi: 74 + (root > 6 ? root - 12 : root), v: -4, send: 0.6 }); }
  }
}
