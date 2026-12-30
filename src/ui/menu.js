// Portada, cómo se juega, ajustes y pausa.
import { RULES, MAZE, MOBS, VILLAINS, GAMES, VIGIL, PERKS, BOONS } from '../core/config.js';
import { h, setText, setAttr, show, key, dec2 } from './dom.js';
import { icon, logo } from './icons.js';
import artClassic from './art/classic.jpg';
import artMaze from './art/maze.jpg';
import artVigil from './art/vigil.jpg';

export function createMenu(ctx) {
  const { api } = ctx;
  let state = {};
  const name = h('input', { id: 'f-name', maxlength: 14, autocomplete: 'nickname', spellcheck: 'false', placeholder: 'Tu nombre' });
  const code = h('input', { id: 'f-code', class: 'code', maxlength: 8, autocomplete: 'off', spellcheck: 'false', placeholder: 'CÓDIGO' });
  const status = h('p', { class: 'status', role: 'status' });
  const withName = (fn) => () => {
    const n = name.value.trim();
    if (!n) { state = { ...state, error: 'Escribe un nombre para que te reconozcan.' }; draw(); name.focus(); api.sound?.('error'); return; }
    if (n !== ctx.settings.name) ctx.save({ name: n });
    fn(n);
  };
  const doJoin = withName((n) => {
    const c = (state.code || code.value).trim().toUpperCase();
    if (!c) { state = { ...state, error: 'Escribe el código de la sala.' }; draw(); code.focus(); api.sound?.('error'); return; }
    api.join(c, n);
  });
  const doCreate = withName((n) => api.create(n, game));
  // Los juegos, a la vista: se elige uno y las acciones de abajo se refieren a él
  let game = GAMES[ctx.settings.game] ? ctx.settings.game : 'maze';
  const pick = (g) => { if (g === game) return; game = g; api.sound?.('click'); ctx.save({ game }); draw(); };
  const ART = { classic: artClassic, maze: artMaze, vigil: artVigil };
  const cards = ['vigil', 'maze', 'classic'].map((k) => ({ k, el: h('button', { class: 'mode ' + k, type: 'button', onclick: () => pick(k), ondblclick: () => bots.click() },
    h('img', { src: ART[k], alt: '', draggable: 'false' }), h('span', { class: 'mode-txt' }, h('span', { class: 'mode-name' }, GAMES[k].name), h('span', { class: 'mode-desc' }, GAMES[k].long)),
    k === 'maze' && h('span', { class: 'mode-foes', 'aria-hidden': 'true', html: VILLAINS.map((m) => icon(m)).join('') })) }));
  const modes = h('div', { class: 'modes', role: 'group', 'aria-label': 'Elige el juego' }, cards.map((c) => c.el));
  const invite = h('button', { class: 'btn primary big', type: 'button', onclick: doJoin });
  const create = h('button', { class: 'btn big', type: 'button', onclick: doCreate }, 'Crear sala');
  const joinBtn = h('button', { class: 'btn', type: 'submit' }, 'Unirse');
  const joinRow = h('form', { class: 'joinrow', onsubmit: (e) => { e.preventDefault(); doJoin(); } },
    h('label', { for: 'f-code', class: 'lbl' }, '¿Te han invitado?'), h('div', {}, code, joinBtn));
  const bots = h('button', { class: 'btn big', type: 'button', onclick: withName((n) => api.practice(n, game)) }, 'Jugar con bots');
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') (state.code ? doJoin : doCreate)(); });

  const invited = h('p', { class: 'invited' });
  const el = h('section', { class: 'screen menu', hidden: true },
    h('header', { class: 'menu-top' }, h('div', { class: 'menu-logo' }, h('span', { class: 'the' }, 'THE'), h('div', { html: logo() })),
      h('p', { class: 'tag' }, 'Cuatro entran. Solo uno escapa.'),
      h('nav', { class: 'menu-nav' },
        h('button', { class: 'link', type: 'button', onclick: () => ctx.modal('how', game) }, 'Cómo se juega'),
        h('button', { class: 'link', type: 'button', onclick: () => ctx.modal('settings') }, 'Ajustes'))),
    modes, invited,
    h('div', { class: 'menu-bar' }, h('div', { class: 'menu-name' }, h('label', { for: 'f-name', class: 'lbl' }, 'Tu nombre'), name),
      h('div', { class: 'menu-go' }, invite, create, bots), joinRow, status));

  function draw() {
    const busy = !!state.busy;
    show(invite, state.code); setText(invite, 'Unirse a la sala ' + (state.code || ''));
    show(joinRow, !state.code); show(modes, !state.code); show(invited, state.code); setText(invited, 'Te esperan en la sala ' + (state.code || ''));
    for (const c of cards) setAttr(c.el, 'aria-pressed', String(c.k === game));
    setText(create, state.code ? 'Crear otra sala' : 'Crear sala');
    create.classList.toggle('primary', !state.code);
    for (const b of [invite, create, joinBtn, bots]) setAttr(b, 'disabled', busy);
    setText(status, state.busy || state.error || '');
    status.classList.toggle('err', !state.busy && !!state.error);
    status.classList.toggle('busy', busy);
  }
  return {
    el,
    set(s = {}) {
      const first = el.hidden;
      state = { ...s }; if (first || !name.value) name.value = ctx.settings.name || '';
      draw();
      if (first && !document.activeElement?.closest('.menu')) (name.value ? (state.code ? invite : create) : name).focus({ preventScroll: true });
    },
  };
}

// ---------- cómo se juega ----------
const W = 'stroke="#8d8069" stroke-width="5" fill="none"';
const DIAGRAMS = [
  // compra: bóveda en esquina
  `<path d="M10 74V10H74" ${W}/><path d="M74 10v26M10 74h26" stroke="#e2b04a" stroke-width="5" stroke-dasharray="6 5"/><path d="M34 26h16v16H34z" fill="#35d0ba"/><path d="M96 26h52M96 42h36M96 58h44" stroke="#ece3d0" stroke-width="5"/>`,
  // sigilos
  `<path d="M8 10h40v28H30M70 10h82v28h-30M8 74h60V56M92 74h60V58" ${W}/>` + [[24, 24, 1], [80, 42, 1], [136, 24, 1], [44, 60, 0], [120, 62, 0]].map(([x, y, f]) => `<path d="M${x} ${y - 10}l10 10-10 10-10-10z" ${f ? 'fill="#e2b04a"' : 'fill="none" stroke="#e2b04a" stroke-width="2.500"'}/>`).join(''),
  // puerta lejana + hilo
  `<path d="M8 10h50M100 10h52v64h-50M8 10v64h52" ${W}/><path d="M22 60h36V34h44v22h24" fill="none" stroke="#e2b04a" stroke-width="3" stroke-dasharray="7 5"/><path d="M16 53h13v13H16z" fill="#35d0ba"/><path d="M130 0h14v66h-14z" fill="#e2b04a" opacity=".35"/><path d="M127 66V46l10-9 10 9v20h-6V50h-8v16z" fill="#e2b04a"/>`,
  // extracción
  `<path d="M30 74V10h100v64" ${W}/><path d="M80 22a20 20 0 1 1-19 14" fill="none" stroke="#e2b04a" stroke-width="7"/><path d="M73 35h14v14H73z" fill="#35d0ba"/><path d="M104 62h13v13h-13z" fill="#ff5470"/>`,
];
const MAZE_DIAGRAMS = [
  // una salida
  `<path d="M10 74V10h140v28M150 60v14H10M38 10v38M66 74V38h28M94 10v14M122 74V34" ${W}/><path d="M22 62V24M22 62h30V24h28v0" fill="none" stroke="#35d0ba" stroke-width="3" stroke-dasharray="6 5"/><path d="M142 38h16v22h-16z" fill="#e2b04a"/>`,
  // muros que cambian
  `<path d="M10 14h54M96 14h54M10 70h140" ${W}/><path d="M64 14v56" stroke="#e2b04a" stroke-width="6"/><path d="M96 14v56" stroke="#e2b04a" stroke-width="3" stroke-dasharray="6 6"/><path d="M72 42h14M80 35l8 7-8 7" fill="none" stroke="#ece3d0" stroke-width="3"/>`,
  // duendes y trampas
  `<path d="M8 12h144M8 74h144" ${W}/><path d="M28 34l14 5h16l14-5-9 16c-2 9-7 13-13 13s-11-4-13-13z" fill="#b9d63c"/><path d="M96 70l5-26 5 26zM110 70l5-32 5 32zM124 70l5-26 5 26z" fill="#ece3d0"/>`,
  // minotauro
  `<path d="M52 12c0 14 6 18 16 18h24c10 0 16-4 16-18 8 20 0 30-14 32l-5 18-7 10H78l-7-10-5-18C52 42 44 32 52 12z" fill="#ff5a45"/><path d="M8 74h40M112 74h40" stroke="#e2b04a" stroke-width="3" stroke-dasharray="7 5"/>`,
];
const MAZE_STEPS = [
  ['Solo hay una salida', 'Todos salís del Claro, en el centro. Quien toca primero el portal gana la ronda.'],
  [`Cada ${MAZE.rules.shiftEvery} s todo cambia`, 'Unos muros se hunden y otros se alzan. El camino de antes ya no sirve.'],
  ['Oleadas', 'Cada oleada estrena un villano y endurece a todos. Los pinchos avisan; las sierras no paran.'],
  ['Minotauros', `Duermen en su guarida. Haz que se estampen contra un muro. Matar a uno te cura y te enseña la salida ${MOBS.boss.thread} s.`],
];
const STEPS = [
  ['Compra', 'Empiezas encerrado en tu bóveda. Gasta tus óbolos: las armas duran una ronda.'],
  [`Reúne ${RULES.need} sigilos`, `Hay ${RULES.sigilsTotal}. No llegan para dos: si te adelantan, róbalos. Quien muere los suelta todos.`],
  ['Corre a la puerta', 'Se abre la salida más lejana y todos ven dónde estás. Eres la presa.'],
  [`Aguanta ${RULES.extractTime} segundos`, 'Quédate en la sala de la puerta. Un rival dentro bloquea la huida.'],
];
const CONTROLS = [
  [['W', 'A', 'S', 'D'], 'Moverse'], [['Mayús'], 'Andar'], [['C'], 'Agacharse sin ruido'], [['C'], 'Corriendo: deslizarse'], [['Espacio'], 'Saltar'], [['Espacio'], 'Junto a un muro: rebotar'], [['C', 'Espacio'], 'Mantener: acelerar a saltos'],
  [['Clic izq.'], 'Disparar'], [['Clic der.'], 'Apuntar'], [['R'], 'Recargar'], [['1', '2'], 'Cambiar de arma'], [['V'], 'Cuerpo a cuerpo'], [['F'], 'Usar (La Vigilia)'],
  [['Q'], 'Habilidad'], [['X'], 'Definitiva'], [['4'], 'Vial de vida'], [['G'], 'Orbe volátil'],
  [['B'], 'Tienda'], [['M'], 'Mapa grande'], [['Tab'], 'Marcador'],
];
const VIGIL_DIAGRAMS = [
  // grieta con tablas
  `<path d="M8 74V10h44M108 10h44v64" ${W}/><path d="M52 10v58M108 10v58" stroke="#8d8069" stroke-width="5"/><path d="M48 24l64 6M48 42l64-5M48 56l64 3" stroke="#e2b04a" stroke-width="7"/><path d="M73 74h14v-12H73z" fill="#35d0ba"/>`,
  // sello de pago
  `<path d="M8 10h56M96 10h56M8 74h56M96 74h56" ${W}/><path d="M64 10v64M96 10v64" stroke="#e2b04a" stroke-width="4"/><path d="M80 24l13 18-13 18-13-18z" fill="#e2b04a"/><path d="M20 42h30M42 34l9 8-9 8" fill="none" stroke="#35d0ba" stroke-width="4"/>`,
  // llama y ofrendas
  `<path d="M62 74h36l-6-16H68z" fill="#8d8069"/><path d="M80 8c4 12 15 16 15 29a15 15 0 0 1-30 0c0-8 6-10 7-17 4 3 6 6 6 10 3-6 4-13 2-22z" fill="#ffb12e"/><path d="M14 74V46h24v28M122 74V46h24v28" ${W}/><circle cx="26" cy="36" r="7" fill="#ff4d8d"/><circle cx="134" cy="36" r="7" fill="#4cc9f0"/>`,
  // levantar
  `<path d="M8 76h144" ${W}/><path d="M34 62h40v10H34z" fill="#ff5a45"/><path d="M86 34h16v38H86z" fill="#35d0ba"/><path d="M88 46L68 60" stroke="#35d0ba" stroke-width="6"/><path d="M54 48V20M44 30l10-11 10 11" fill="none" stroke="#e2b04a" stroke-width="5"/>`,
];
const VIGIL_STEPS = [
  ['Sella las grietas', 'Los Perdidos arrancan las tablas y trepan. Mantén F junto a una grieta para repararla y ganar óbolos.'],
  ['Compra en los muros', `Cada impacto paga; a la máscara, más. Abre sellos, coge armas de la pared o prueba suerte en la urna (${VIGIL.urn.price}).`],
  ['Prende la Llama', 'Está en El Oráculo. Sin ella, los altares y la forja duermen.'],
  ['Nadie se queda atrás', `Un caído aguanta ${VIGIL.bleed} s en el suelo. Mantén F a su lado para levantarlo. Si caéis todos, se acabó.`],
];
const steps = (list, pics) => h('ol', { class: 'steps' }, list.map(([t, d], i) => h('li', {}, h('div', { html: `<svg viewBox="0 0 160 84" aria-hidden="true">${pics[i]}</svg>` }), h('h3', {}, t), h('p', {}, d))));
export function howContent(ctx, game = 'classic') {
  const classic = h('div', {}, steps(STEPS, DIAGRAMS), classicNote());
  const maze = h('div', {}, steps(MAZE_STEPS, MAZE_DIAGRAMS), h('ul', { class: 'foes' }, VILLAINS.map((k) => [k, MOBS[k]]).map(([k, m]) => h('li', { class: k }, h('span', { html: icon(k) }), h('div', {}, h('h3', {}, m.name), h('p', {}, m.tip))))), h('p', { class: 'how-shift' }, h('b', {}, 'Al morir vuelves al Claro.'), ` Allí nadie puede herirte y está la tienda. Si a los ${Math.floor(MAZE.rules.collapseAt / 60)} minutos nadie ha salido, la salida se revela a todos.`));
  const row = (o, note) => Object.entries(o).map(([, m]) => h('li', { style: { color: m.color } }, h('span', { html: icon(m.icon) }), h('div', {}, h('h3', {}, m.name), h('p', {}, note(m)))));
  const vigil = h('div', {}, steps(VIGIL_STEPS, VIGIL_DIAGRAMS), h('ul', { class: 'foes' }, row(PERKS, (m) => `${m.desc}. ${m.price} óbolos`), row(BOONS, (m) => `${m.desc}. Lo sueltan los caídos`)),
    h('p', { class: 'how-shift' }, h('b', {}, `Cada ${VIGIL.boss} oleadas baja el Minotauro.`), ' Entre oleadas el santuario mueve sus muros. Se juega de 1 a 4, siempre en el mismo bando, y no hay tienda: todo está en las paredes.'));
  let now = game; const draw = () => { show(classic, now === 'classic'); show(maze, now === 'maze'); show(vigil, now === 'vigil'); }; draw();
  return h('div', { class: 'how' }, ctx.segmented(Object.entries(GAMES).map(([k, g]) => [k, g.name]), () => now, (v) => { now = v; draw(); }).el, classic, maze, vigil, controls());
}
const classicNote = () => h('p', { class: 'how-shift' }, h('b', {}, `Cada ${RULES.shiftEvery} s el laberinto se mueve.`), ` Unos muros se hunden y otros se alzan; el reloj de arriba te avisa ${RULES.shiftWarn} s antes. En el minuto ${Math.floor(RULES.collapseAt / 60)}:${RULES.collapseAt % 60} empieza el Colapso: cada vez hacen falta menos sigilos.`);
const controls = () => h('dl', { class: 'controls' }, CONTROLS.map(([k, t]) => h('div', {}, h('dt', {}, k.map(key)), h('dd', {}, t))));

// ---------- ajustes ----------
export function settingsContent(ctx) {
  const range = (k, label, min, max, step, fmt) => {
    const out = h('output', { for: 's-' + k }), inp = h('input', { id: 's-' + k, type: 'range', min, max, step });
    const paint = () => { out.textContent = fmt(+inp.value); inp.style.setProperty('--v', (inp.value - min) / (max - min)); };
    inp.value = ctx.settings[k]; paint();
    inp.addEventListener('input', () => { paint(); ctx.save({ [k]: +inp.value }); });
    return h('div', { class: 'set-row' }, h('label', { for: 's-' + k }, label), inp, out);
  };
  const toggle = (k, label) => {
    const inp = h('input', { id: 's-' + k, type: 'checkbox', role: 'switch', onchange: () => ctx.save({ [k]: inp.checked }) });
    inp.checked = !!ctx.settings[k];
    return h('div', { class: 'set-row' }, h('label', { for: 's-' + k }, label), inp);
  };
  const pct = (v) => Math.round(v * 100) + ' %';
  const name = h('input', { id: 's-name', maxlength: 14, spellcheck: 'false', onchange: () => name.value.trim() && ctx.save({ name: name.value.trim() }) });
  name.value = ctx.settings.name || '';
  return h('div', { class: 'settings' },
    h('fieldset', {}, h('legend', {}, 'Puntería'), range('sens', 'Sensibilidad del ratón', 0.1, 4, 0.05, dec2), toggle('invertY', 'Invertir eje vertical')),
    h('fieldset', {}, h('legend', {}, 'Sonido'), range('master', 'Volumen general', 0, 1, 0.05, pct), range('music', 'Música', 0, 1, 0.05, pct), range('sfx', 'Efectos', 0, 1, 0.05, pct)),
    h('fieldset', {}, h('legend', {}, 'Imagen'),
      h('div', { class: 'set-row' }, h('span', { id: 's-q' }, 'Calidad gráfica'),
        ctx.segmented([['low', 'Baja'], ['medium', 'Media'], ['high', 'Alta']], () => ctx.settings.quality, (v) => ctx.save({ quality: v }), 's-q').el),
      range('fov', 'Campo de visión', 70, 110, 1, (v) => v + '°'), toggle('shake', 'Temblor de cámara')),
    h('fieldset', {}, h('legend', {}, 'Partida'), h('div', { class: 'set-row' }, h('label', { for: 's-name' }, 'Nombre'), name), toggle('autoSprint', 'Esprintar siempre (Mayús para andar)'), toggle('minimapRotate', 'El minimapa gira contigo')));
}

export function createPause(ctx) {
  const first = h('button', { class: 'btn primary big', type: 'button', onclick: () => ctx.api.resume() }, 'Continuar');
  const el = h('section', { class: 'screen pause', hidden: true }, h('div', { class: 'pause-col' },
    h('h2', {}, 'Pausa'), h('p', {}, 'La partida sigue sin ti.'), first,
    h('button', { class: 'btn', type: 'button', onclick: () => ctx.modal('settings') }, 'Ajustes'),
    h('button', { class: 'btn', type: 'button', onclick: () => ctx.modal('how') }, 'Cómo se juega'),
    h('button', { class: 'btn danger', type: 'button', onclick: () => ctx.api.leave() }, 'Salir de la partida')));
  return { el, focus: () => first.focus() };
}
