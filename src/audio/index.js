// API pública del sonido. Antes de unlock() no existe AudioContext: todo es inofensivo y sin avisos. Nunca lanza.
import { Bank } from './bank.js';
import { Engine } from './engine.js';
import { Music } from './music.js';
import { Director } from './director.js';
import { ultReady } from '../core/view.js';

const LOOKAHEAD = 0.4;

export function createAudio(settings = {}) {
  let ctx = null, eng = null, music = null, dir = null, sceneName = 'menu', conf = { ...settings }, warned = false, bank = null;
  const safe = (fn) => { try { return fn(); } catch (err) { if (!warned) { warned = true; console.warn('[audio]', err); } } };
  safe(() => { bank = new Bank(); });
  const running = () => ctx && ctx.state === 'running';

  function unlock() {
    safe(() => {
      if (running() || !bank) return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // aún sin gesto: el navegador protestaría
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC({ latencyHint: 'interactive' });
        eng = new Engine(ctx, bank, conf); music = new Music(eng); dir = new Director(eng, music); dir.scene(sceneName);
        setInterval(() => safe(() => { if (!running()) return; eng.tick(); if (!document.hidden) music.pump(ctx.currentTime + LOOKAHEAD); }), 90);
      }
      ctx.resume()?.catch?.(() => {});
    });
  }
  for (const k of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(k, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => safe(() => {
    if (!ctx) return;
    if (document.hidden) { music.pause(); for (const x of dir.loops.values()) eng.stop(x, 0.3); dir.loops.clear(); } // sin fotogramas los bucles se quedarían clavados
    else { ctx.resume()?.catch?.(() => {}); music.resume(); }
  }));

  return {
    unlock,
    event(e, V) { if (running() && e) safe(() => dir.event(e, V)); },
    update(V) { if (running() && V?.S) safe(() => { V.me && (V = { ...V, ultReady: ultReady(V.me) }); dir.update(V); }); },
    scene(name) { sceneName = name; if (dir) safe(() => dir.scene(name)); },
    ui(kind) { if (running()) safe(() => eng.play('ui_' + kind, { key: 'ui' })); },
    setSettings(s) { conf = { ...conf, ...s }; if (eng) safe(() => eng.setSettings(conf)); },
    get debug() { return { ctx, eng, music, dir, bank }; },
  };
}
