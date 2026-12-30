// Arranque: une red, juego, render, interfaz y audio.
import { Renderer } from './render/index.js';
import { CharStage } from './render/stage.js';
import { createUI } from './ui/index.js';
import { createAudio } from './audio/index.js';
import { Input } from './input.js';
import { Session } from './net/session.js';
import { Game } from './game.js';
import { loadSettings, saveSettings } from './settings.js';

const settings = loadSettings();
const canvas = document.getElementById('game');
const input = new Input(canvas), audio = createAudio(settings);
let session = null, game = null, stage = null, screen = 'menu';

const linkCode = () => new URLSearchParams(location.hash.slice(1)).get('sala')?.toUpperCase() || '';
const linkFor = (code) => location.href.split('#')[0] + '#sala=' + code;
const setHash = (code) => history.replaceState(null, '', code ? '#sala=' + code : location.pathname + location.search);

const api = {
  create: (name, game) => open(name, (s) => s.host(name, { game })),
  practice: (name, game) => open(name, (s) => { s.host(name, { offline: true, game }); for (let i = 0; i < 3; i++) s.do({ a: 'bot', v: 1 }); }),
  join(code, name) {
    code = String(code || '').trim().toUpperCase().replace(/.*SALA=/, '');
    if (!code) return ui.menu({ error: 'Escribe el código de la sala.' });
    open(name, (s) => { ui.menu({ code, busy: 'Buscando la sala ' + code + '…' }); s.join(name, code); });
  },
  setChar: (v) => session?.do({ a: 'char', v }),
  setReady: (v) => session?.do({ a: 'ready', v }),
  setTeam: (id, v) => session?.do({ a: 'team', id, v }),
  setMode: (v) => session?.do({ a: 'mode', v }),
  setGame: (v) => session?.do({ a: 'game', v }),
  setWins: (v) => session?.do({ a: 'wins', v }),
  addBot: (v = 1) => session?.do({ a: 'bot', v }),
  removePlayer: (id) => session?.do({ a: 'kick', id }),
  start: () => session?.do({ a: 'start' }),
  leave: () => close(),
  async copyLink() { try { await navigator.clipboard.writeText(linkFor(session.L.code)); ui.toast('Enlace copiado. Pásaselo a tus amigos.'); } catch { ui.toast(linkFor(session.L.code)); } },
  previewChar(id) { if (!stage && ui.stageCanvas && !location.search.includes('norender')) stage = new CharStage(ui.stageCanvas); stage?.show(id); },
  buy: (item) => session?.sendCmd({ c: 'buy', item }),
  resume: () => { if (game) { game.paused = false; ui.pause(false); if (ui.shopOpen) ui.toggleShop(false); input.lock(); } },
  rematch: () => session?.toLobby(),
  saveSettings(s) { Object.assign(settings, s); saveSettings(settings); render.setSettings(settings); audio.setSettings(settings); },
  onShop: (on) => { if (!game || game.over) return; if (on) input.unlock(); else if (!game.paused) input.lock(); },
  sound: (k) => audio.ui(k),
  settings,
};
const ui = createUI(document.getElementById('ui'), api);
// La primera vez el navegador compila los shaders y se bloquea unos segundos: antes, que se vea algo
const boot = document.createElement('div');
boot.textContent = 'Levantando el laberinto…'; boot.setAttribute('role', 'status');
boot.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#0b0a0d;color:#e8dcc3;font:600 20px/1.4 system-ui;letter-spacing:.04em;z-index:99';
document.body.append(boot);
await new Promise((r) => { const t = setTimeout(r, 300); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
// ?norender: sin gráficos, para probar la red con muchos navegadores a la vez
const headless = location.search.includes('norender');
const render = headless ? new Proxy({}, { get: () => () => {} }) : new Renderer(canvas, settings);
boot.remove();

function go(name) {
  screen = name;
  stage?.setActive(name === 'lobby');
  input.enabled = name === 'game';
  render.showMenu(name !== 'game');
  audio.scene(name);
}
function open(name, how) {
  audio.unlock();
  if (name) { settings.name = name; saveSettings(settings); }
  session?.leave();
  const s = session = new Session({
    lobby(L) { if (s !== session) return; if (L.code) setHash(L.code); if (!L.playing) { if (screen !== 'lobby') go('lobby'); ui.lobby(L, s.id); } },
    start() { game = new Game({ session: s, input, render, ui, audio, settings }); go('game'); ui.game(); input.lock(); },
    snap: (S) => game?.onSnap(S),
    events: (l) => game?.onEvents(l),
    lobbyAgain() { game = null; input.unlock(); go('lobby'); ui.lobby(s.L, s.id); },
    closed(why) { if (s === session) close(why); },
    toast: (t) => ui.toast(t),
  });
  how(s);
}
function close(error) {
  const code = linkCode();
  session?.leave(); session = game = null; input.unlock();
  if (!error) setHash('');
  go('menu'); ui.menu({ error, code: error ? code : '' });
}

input.on = {
  key: (c) => game?.key(c), keyup: (c) => game?.keyup(c), wheel: () => game?.wheel(),
  lock(on) {
    if (!game || game.over) return;
    if (on) { game.paused = false; ui.pause(false); if (ui.shopOpen) ui.toggleShop(false); }
    else if (!ui.shopOpen) { game.paused = true; ui.pause(true); }
  },
};
canvas.addEventListener('mousedown', () => { audio.unlock(); if (game && !game.over && !input.locked && !ui.shopOpen) input.lock(); });
addEventListener('pointerdown', () => audio.unlock(), { once: true });
addEventListener('resize', () => { render.resize(); stage?.resize(); });
addEventListener('beforeunload', (e) => { if (game && !game.over && !session?.offline) e.preventDefault(); });
addEventListener('hashchange', () => { if (screen === 'menu' && linkCode()) ui.menu({ code: linkCode() }); });

go('menu'); ui.menu({ code: linkCode() });
let last = performance.now();
(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (game?.snaps.length) game.frame(dt); else render.frame();
})(last);

if (import.meta.env.DEV || location.search.includes('debug')) window.__maze = { get session() { return session; }, get game() { return game; }, render, ui, audio, api };
