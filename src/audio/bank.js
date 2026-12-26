// Banco de sonidos: AudioBuffers horneados al cargar la página (no hace falta AudioContext, así no hay avisos de autoplay).
import { JOBS, DEFS, bake } from './bake.js';
import { SR } from './dsp.js';

export class Bank {
  constructor({ worker = true } = {}) {
    this.map = new Map(); this.last = new Map(); this.waiting = new Map();
    this.ready = new Promise((res) => { this.done = res; });
    let w = null;
    if (worker) try { w = new Worker(new URL('./bake.worker.js', import.meta.url), { type: 'module' }); } catch { w = null; }
    if (!w) return void this.local();
    w.onmessage = ({ data }) => { if (data.done) { w.terminate(); this.done(); } else this.put(data); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); this.local(); };
  }
  async local() {
    let t = performance.now();
    for (const j of JOBS) {
      if (this.map.get(j[0])?.[j[1]]) continue;
      this.put(bake(j));
      if (performance.now() - t > 8) { await new Promise((r) => setTimeout(r, 4)); t = performance.now(); }
    }
    this.done();
  }
  put({ name, i, chs, gain }) {
    try {
      const b = new AudioBuffer({ numberOfChannels: chs.length, length: chs[0].length, sampleRate: SR });
      chs.forEach((c, k) => b.copyToChannel(c, k));
      if (!this.map.has(name)) this.map.set(name, []);
      this.map.get(name)[i] = { b, gain, def: DEFS[name] };
      this.waiting.get(name)?.(b); this.waiting.delete(name);
    } catch { /* navegador sin AudioBuffer: silencio */ }
  }
  /** Variante al azar sin repetir la última. */
  get(name) {
    const v = this.map.get(name)?.filter(Boolean);
    if (!v?.length) return null;
    let i = Math.floor(Math.random() * v.length);
    if (v.length > 1 && i === this.last.get(name)) i = (i + 1) % v.length;
    this.last.set(name, i);
    return v[i];
  }
  when(name, fn) { const v = this.map.get(name)?.[0]; if (v) fn(v.b); else this.waiting.set(name, fn); }
}
