// Mezclador: buses, reverberación, voces 3D con oclusión, límite de voces y limpieza. Vale para AudioContext y OfflineAudioContext.
import { db } from './dsp.js';

const MAX_VOICES = 40, MAX_HRTF = 6;
const vol = (x) => { const v = Math.max(0, Math.min(1, Number(x) || 0)); return v * v; }; // mando perceptivo
const finite = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z);

/** Atenuación por distancia: inversa desde `ref`, con fundido a cero en `max` y suelo para los avisos globales. */
export function attenuation(def, d) {
  const ref = def.ref ?? 5, max = def.max ?? 60, g = d <= ref ? 1 : ref / d;
  const e = Math.min(1, Math.max(0, (max - d) / (max * 0.3)));
  return Math.max(def.floor || 0, g * e);
}

export class Engine {
  constructor(ctx, bank, settings = {}) {
    this.ctx = ctx; this.bank = bank; this.voices = []; this.bag = []; this.ear = null; this.world = null; this.duckTo = 1; this.duckUntil = 0; this.recent = new Map();
    const G = (to, v = 1) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // salida: compresor-limitador → recorte suave (nunca pasa de 0,97)
    const sh = ctx.createWaveShaper(), N = 4097, cv = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 4 - 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.25 * Math.tanh((a - 0.72) / 0.25)); }
    sh.curve = cv; sh.connect(ctx.destination);
    const pre = G(sh, 0.5 * db(-3.3)), comp = ctx.createDynamicsCompressor(); // −3,3: compensa la ganancia automática del compresor
    comp.threshold.value = -6; comp.ratio.value = 12; comp.knee.value = 4; comp.attack.value = 0.002; comp.release.value = 0.14; comp.connect(pre);
    this.master = G(comp); this.sfx = G(this.master);
    // música: hueco fijo en la banda de los pasos + atenuación dinámica + filtro (muerto / en pausa)
    this.musicVol = G(this.master); this.duckNode = G(this.musicVol);
    this.musicLp = ctx.createBiquadFilter(); this.musicLp.type = 'lowpass'; this.musicLp.frequency.value = 18000; this.musicLp.Q.value = 0.5; this.musicLp.connect(this.duckNode);
    const dip = ctx.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 560; dip.Q.value = 0.7; dip.gain.value = -4; dip.connect(this.musicLp);
    this.music = dip;
    // reverberaciones de piedra
    const rev = (ir, ret) => { const c = ctx.createConvolver(); c.normalize = false; c.connect(G(this.sfx, ret)); const s = G(c); bank.when(ir, (b) => { try { c.buffer = b; } catch { /* */ } }); return s; };
    this.corridor = rev('ir_corridor', 0.55); this.hall = rev('ir_hall', 0.6);
    this.musicSend = (() => { const c = ctx.createConvolver(); c.normalize = false; c.connect(G(this.music, 0.5)); bank.when('ir_hall', (b) => { try { c.buffer = b; } catch { /* */ } }); return G(c); })();
    this.setSettings(settings, true);
  }

  setSettings(s, now) {
    const t = this.ctx.currentTime, set = (n, v) => (now ? (n.gain.value = v) : n.gain.setTargetAtTime(v, t, 0.03));
    set(this.master, vol(s.master ?? 0.8)); set(this.musicVol, vol(s.music ?? 0.5)); set(this.sfx, vol(s.sfx ?? 0.9));
  }

  /** Guarda nodos para desconectarlos cuando acaben (música). */
  track(nodes, end) { this.bag.push({ nodes, end }); }

  setEar(cam, world) {
    this.world = world || null;
    if (!finite(cam)) return;
    this.ear = { x: cam.x, y: cam.y || 1.6, z: cam.z };
    const l = this.ctx.listener, a = cam.yaw || 0, b = cam.pitch || 0, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
    const o = [-sa * cb, sb, -ca * cb, sa * sb, cb, ca * sb];
    if (l.positionX) {
      l.positionX.value = this.ear.x; l.positionY.value = this.ear.y; l.positionZ.value = this.ear.z;
      l.forwardX.value = o[0]; l.forwardY.value = o[1]; l.forwardZ.value = o[2]; l.upX.value = o[3]; l.upY.value = o[4]; l.upZ.value = o[5];
    } else { l.setPosition(this.ear.x, this.ear.y, this.ear.z); l.setOrientation(...o); }
  }

  /** Ganancia y corte de una posición oída desde la cámara. */
  hear(def, p) {
    const e = this.ear || { x: 0, y: 1.6, z: 0 }, d = Math.hypot(p.x - e.x, (p.y ?? 1) - e.y, p.z - e.z);
    let g = attenuation(def, d), f = 20000 * Math.exp(-d / 42);
    if (g > 0.003 && this.world) {
      let clear = true;
      try { clear = this.world.los(e, { x: p.x, y: Math.max(0.4, p.y ?? 1), z: p.z }); } catch { /* mundo a medio cambiar */ }
      if (!clear) { if (def.floor) { g *= db(-3); f = Math.min(f, 2600); } else { g *= db(-5); f = Math.min(f, 900); } }
    }
    return { g, f: Math.max(def.floor ? 1800 : 500, f), d };
  }

  hallAt(p) { try { const r = this.world?.roomAt(p.x, p.z); return !!r && (r === 'heart' || r.startsWith('gate')); } catch { return false; } }

  /** o: { pos, vol, rate, delay, follow(V)→pos|null, loop, key } — sin pos suena en 2D. Devuelve la voz o null. */
  play(name, o = {}) {
    const hit = this.bank.get(name);
    if (!hit) return null;
    const { ctx } = this, { def, b, gain } = hit, now = ctx.currentTime;
    if (o.pos && !finite(o.pos)) return null;
    if (o.key) { const k = name + o.key, l = this.recent.get(k); if (l !== undefined && now - l < 0.03 && now >= l) return null; this.recent.set(k, now); if (this.recent.size > 200) this.recent.clear(); }
    const v = o.vol ?? 1, h = o.pos ? this.hear(def, o.pos) : { g: 1, f: 20000, d: 0 };
    if (h.g * v < 0.004) return null;
    const pr = def.pr ?? 3, score = pr + Math.min(1, h.g * v);
    if (this.voices.length >= MAX_VOICES) { // roba la menos importante
      let w = null; for (const x of this.voices) if (!x.dying && (!w || x.score < w.score)) w = x;
      if (!w || w.score > score) return null;
      this.stop(w, 0.01); this.voices.splice(this.voices.indexOf(w), 1); this.bag.push({ nodes: w.nodes, end: now + 0.08 });
    }
    const t = now + (o.delay || 0), rate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * (def.pv || 0));
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = ctx.createGain(); s.connect(g);
    const nodes = [s, g]; let lp = null, pan = null, tail = g;
    if (o.pos) {
      lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = h.f; g.connect(lp);
      pan = ctx.createPanner(); pan.rolloffFactor = 0; pan.distanceModel = 'linear'; // la distancia la calculamos nosotros
      pan.panningModel = h.d < 32 && this.voices.filter((x) => x.hrtf).length < MAX_HRTF ? 'HRTF' : 'equalpower';
      this.place(pan, o.pos); lp.connect(pan); pan.connect(this.sfx); nodes.push(lp, pan); tail = lp;
    } else g.connect(this.sfx);
    if (def.rev) {
      const send = ctx.createGain(), far = Math.min(1, h.d / 30);
      send.gain.value = def.rev * (o.pos ? 0.6 + far * 0.8 : 0.6); tail.connect(send); send.connect(def.floor || this.hallAt(o.pos || this.ear || { x: 0, z: 0 }) ? this.hall : this.corridor); nodes.push(send);
    }
    const x = { name, def, s, g, lp, pan, nodes, base: gain * v, pos: o.pos && { ...o.pos }, follow: o.follow, loop: !!o.loop, end: o.loop ? Infinity : t + b.duration / rate + 0.05, score, hrtf: pan?.panningModel === 'HRTF', next: 0 };
    if (o.loop) { s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(gain * v * h.g, t, 0.25); s.start(t, Math.random() * b.duration); }
    else { g.gain.value = gain * v * h.g; s.start(t); }
    this.voices.push(x);
    return x;
  }
  place(pan, p) { const y = p.y ?? 1; if (pan.positionX) { pan.positionX.value = p.x; pan.positionY.value = y; pan.positionZ.value = p.z; } else pan.setPosition(p.x, y, p.z); }

  stop(x, fade = 0.08) {
    if (!x || x.dying) return;
    x.dying = true; const t = this.ctx.currentTime;
    x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0, t, fade / 4);
    try { x.s.stop(t + fade * 1.6); } catch { /* ya parada */ }
    x.end = Math.min(x.end, t + fade * 1.6 + 0.02);
  }

  /** Cada fotograma: recoloca voces largas y recalcula su oclusión a ~8 Hz. */
  update(V) {
    const t = this.ctx.currentTime;
    this.setEar(V.cam, V.world);
    for (const x of this.voices) {
      if (!x.pan || x.dying || (!x.loop && x.end - t < 0.3)) continue;
      const p = x.follow?.(V); if (p && finite(p)) { x.pos = { x: p.x, y: p.y, z: p.z }; this.place(x.pan, x.pos); }
      if (t < x.next) continue;
      x.next = t + 0.12; const h = this.hear(x.def, x.pos);
      x.g.gain.setTargetAtTime(x.base * h.g, t, 0.06); x.lp.frequency.setTargetAtTime(h.f, t, 0.06);
    }
    this.tick();
  }

  duck(dB, hold) {
    const g = db(dB), t = this.ctx.currentTime;
    if (g <= this.duckTo || t > this.duckUntil) this.duckTo = g;
    this.duckUntil = Math.max(this.duckUntil, t + hold);
    this.duckNode.gain.cancelScheduledValues(t); this.duckNode.gain.setTargetAtTime(this.duckTo, t, 0.035); this.ducked = true;
  }
  muffle(on) { if (on !== this.muffled) { this.muffled = on; this.musicLp.frequency.setTargetAtTime(on ? 620 : 18000, this.ctx.currentTime, on ? 0.15 : 0.5); } }

  /** Limpieza; también la llama un temporizador, porque con la pestaña oculta no hay fotogramas. */
  tick() {
    const t = this.ctx.currentTime, off = (nodes) => { for (const n of nodes) try { n.disconnect(); } catch { /* */ } };
    if (this.ducked && t > this.duckUntil) { this.ducked = false; this.duckTo = 1; this.duckNode.gain.cancelScheduledValues(t); this.duckNode.gain.setTargetAtTime(1, t, 0.45); }
    if (this.voices.some((x) => x.end < t)) this.voices = this.voices.filter((x) => x.end >= t || off(x.nodes));
    if (this.bag.some((x) => x.end < t)) this.bag = this.bag.filter((x) => x.end >= t || off(x.nodes));
  }
}
