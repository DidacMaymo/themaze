// Interfaz de THE MAZE. createUI(root, api): contrato en docs/ARCHITECTURE.md
import '@fontsource/big-shoulders-display/latin-600.css';
import '@fontsource/big-shoulders-display/latin-800.css';
import '@fontsource/big-shoulders-display/latin-900.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-800.css';
import './style.css';
import './hud.css';
import { h, show } from './dom.js';
import { createMenu, createPause, howContent, settingsContent } from './menu.js';
import { createLobby } from './lobby.js';
import { createHud } from './hud.js';
import { createShop } from './shop.js';
import { createScoreboard, createEnd } from './results.js';

export const DEFAULTS = { name: '', game: 'maze', sens: 1, fov: 90, quality: 'medium', master: 0.8, music: 0.5, sfx: 0.9, minimapRotate: true, shake: true, invertY: false, autoSprint: true };

export function createUI(root, api) {
  let settings = { ...DEFAULTS, ...(api.settings || {}) };
  let last = null, L = null, myId = null, screen = null, opener = null;

  const ctx = {
    api,
    get settings() { return settings; },
    get isHost() { return !L || !myId || L.hostId === myId; },
    save(patch) {
      settings = { ...settings, ...patch };
      api.saveSettings?.({ ...settings });
    },
    /** Grupo de opciones excluyentes. options: [[valor, texto]] */
    segmented(options, get, set, labelId) {
      const btns = options.map(([v, t]) => h('button', { type: 'button', onclick: () => { api.sound?.('click'); set(v); draw(); } }, t));
      const draw = () => btns.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === get())));
      draw();
      return { el: h('div', { class: 'seg', role: 'group', 'aria-labelledby': labelId }, btns), draw };
    },
    modal(kind, game = L?.game) {
      opener = document.activeElement;
      modalTitle.textContent = kind === 'how' ? 'Cómo se juega' : 'Ajustes';
      modalBody.replaceChildren(kind === 'how' ? howContent(ctx, game) : settingsContent(ctx));
      modal.hidden = false; modalClose.focus();
    },
  };

  const menu = createMenu(ctx), lobby = createLobby(ctx), hud = createHud(ctx), shop = createShop(ctx), pause = createPause(ctx), score = createScoreboard(ctx), end = createEnd(ctx);
  const modalTitle = h('h2', { id: 'modal-t' }), modalBody = h('div', { class: 'modal-body' });
  const closeModal = () => { modal.hidden = true; opener?.focus?.(); };
  const modalClose = h('button', { class: 'btn small', type: 'button', onclick: closeModal }, 'Cerrar');
  const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-t', hidden: true, onclick: (e) => e.target === modal && closeModal() },
    h('div', { class: 'modal-box' }, h('header', {}, modalTitle, modalClose), modalBody));
  const toasts = h('div', { class: 'toasts', role: 'status' });

  root.classList.add('mz');
  root.replaceChildren(hud.el, shop.el, score.el, pause.el, lobby.el, menu.el, end.el, modal, toasts);

  const go = (name) => {
    if (screen === 'lobby' && name !== 'lobby') lobby.leave();
    screen = name;
    show(menu.el, name === 'menu'); show(lobby.el, name === 'lobby'); show(hud.el, name === 'game'); show(end.el, name === 'end');
    if (name !== 'game') { shop.toggle(false); show(pause.el, false); show(score.el, false); modal.hidden = true; }
    root.dataset.screen = name;
  };

  // Sonido de paso y clic para todos los botones, y teclado del modal
  root.addEventListener('pointerover', (e) => { const b = e.target.closest?.('button'); if (b && !b.disabled && !b.contains(e.relatedTarget)) api.sound?.('hover'); });
  root.addEventListener('click', (e) => { const b = e.target.closest?.('.btn, .link, .mini, .seat-add'); if (b && !b.classList.contains('ready')) api.sound?.('click'); });
  window.addEventListener('keydown', (e) => {
    if (!modal.hidden) {
      if (e.key === 'Escape') { closeModal(); e.preventDefault(); e.stopImmediatePropagation(); }
      if (e.key === 'Tab') { // el foco no sale del diálogo
        const f = [...modal.querySelectorAll('button, input')], i = f.indexOf(document.activeElement);
        if (i < 0 || (e.shiftKey ? i === 0 : i === f.length - 1)) { f[e.shiftKey ? f.length - 1 : 0].focus(); e.preventDefault(); }
        e.stopImmediatePropagation();
      }
    } else if (screen === 'game' && shop.open) shop.key(e);
  }, true);

  return {
    menu(state = {}) { go('menu'); menu.set(state); },
    lobby(l, id) { L = l; myId = id; if (screen !== 'lobby') go('lobby'); lobby.set(l, id); },
    game() { go('game'); document.activeElement?.blur?.(); hud.reset(); },
    update(V) { last = V; if (screen !== 'game') return; hud.update(V, shop.open); if (shop.open) shop.update(V); if (!score.el.hidden) score.update(V); },
    event(e, V) { last = V; hud.event(e, V); shop.event(e, V); },
    toast(text, kind = '') {
      const t = h('p', { class: 'toast ' + kind }, text);
      toasts.append(t); while (toasts.children.length > 3) toasts.firstChild.remove();
      setTimeout(() => t.remove(), 3500);
    },
    pause(on) { show(pause.el, on); if (on) { shop.toggle(false); pause.focus(); } else modal.hidden = true; },
    get settings() { return settings; },
    set settings(s) { settings = { ...settings, ...s }; },
    get shopOpen() { return shop.open; },
    toggleShop(force) { return shop.toggle(force ?? !shop.open, last); },
    scoreboard(on) { show(score.el, on); if (on && last) score.update(last); },
    bigMap(on) { hud.bigMap(on); },
    end(V) { last = V; go('end'); end.set(V); },
    get stageCanvas() { return lobby.stage; },
  };
}
