// Vestíbulo: plazas, elección de personaje y reglas. El DOM se crea una vez y se parchea.
import { GAMES, CHARS, CHAR_IDS, TEAM_COLORS, CORNER_NAMES, MAX_PLAYERS } from '../core/config.js';
import { DUO_COLORS, DUO_NAMES } from '../core/view.js';
import { h, setText, setHtml, setClass, setVar, setAttr, show } from './dom.js';
import { icon, logo } from './icons.js';

const SKILLS = ['Fácil', 'Normal', 'Difícil'];
const COLOR_NAMES = DUO_NAMES.map((n) => n.replace('Equipo ', ''));

/** Por qué no se puede empezar, o '' si se puede. */
export function startBlock(L) {
  const P = L.players, coop = L.game === 'vigil';
  if (L.connecting) return 'Conectando…';
  if (P.length < 2 && !coop) return 'Falta al menos un rival: invita a alguien o añade un bot.';
  if (L.mode === 'teams' && !coop) {
    const n = [0, 1].map((t) => P.filter((p) => p.team === t).length);
    if (!n[0] || !n[1]) return 'Cada equipo necesita al menos un jugador.';
    if (n[0] > 2 || n[1] > 2) return 'Máximo dos jugadores por equipo.';
  }
  const list = (a) => a.map((p) => p.name).join(' y ');
  const noChar = P.filter((p) => !p.bot && !p.char);
  if (noChar.length) return `Sin personaje: ${list(noChar)}.`;
  const wait = P.filter((p) => !p.bot && !p.ready);
  if (wait.length) return `Falta que confirme: ${list(wait)}.`;
  return '';
}

export function createLobby(ctx) {
  const { api } = ctx;
  let L = null, myId = null, focus = null, picked = null, botSkill = 1;
  const me = () => L?.players.find((p) => p.id === myId);
  const isHost = () => L?.hostId === myId;

  // --- plazas ---
  const seats = Array.from({ length: MAX_PLAYERS }, (_, i) => {
    const s = { emblem: h('span', { class: 'seat-emblem' }), name: h('span', { class: 'seat-name' }), sub: h('span', { class: 'seat-sub' }), state: h('span', { class: 'seat-state' }), id: null };
    s.team = h('button', { class: 'mini team', type: 'button', onclick: () => { const p = L.players[i]; if (p) { api.sound?.('click'); api.setTeam(p.id, p.team ? 0 : 1); } } });
    s.kick = h('button', { class: 'mini', type: 'button', html: icon('x'), onclick: () => s.id && api.removePlayer(s.id) });
    s.add = h('button', { class: 'seat-add', type: 'button', onclick: () => api.addBot(botSkill) }, 'Añadir bot');
    s.el = h('li', { class: 'seat' }, s.emblem, h('div', { class: 'seat-txt' }, s.name, s.sub), s.state, s.team, s.kick, s.add);
    return s;
  });

  // --- cabecera ---
  const codeLbl = h('span', { class: 'lbl' }), codeEl = h('strong', { class: 'room-code' });
  const copy = h('button', { class: 'btn small', type: 'button', html: icon('link') + '<span>Copiar enlace</span>', onclick: () => {
    api.copyLink(); const t = copy.lastElementChild; t.textContent = 'Enlace copiado'; clearTimeout(copy._t); copy._t = setTimeout(() => { t.textContent = 'Copiar enlace'; }, 1800);
  } });

  // --- reglas ---
  const rule = (label, seg) => { const val = h('span', { class: 'rule-val' }); return { seg, val, el: h('div', { class: 'rule' }, h('span', { class: 'lbl' }, label), seg.el, val) }; };
  const game = rule('Juego', ctx.segmented(Object.entries(GAMES).map(([k, g]) => [k, g.name]), () => L?.game, (v) => api.setGame(v)));
  const gameDesc = h('p', { class: 'rule-desc' }); game.el.append(gameDesc);
  const mode = rule('Bandos', ctx.segmented([['ffa', 'Todos contra todos'], ['teams', 'Equipos']], () => L?.mode, (v) => api.setMode(v)));
  const wins = rule('Rondas para ganar', ctx.segmented([[1, '1'], [2, '2'], [3, '3'], [5, '5']], () => L?.wins, (v) => api.setWins(v)));
  const skill = rule('Dificultad de los bots', ctx.segmented(SKILLS.map((n, i) => [i, n]), () => botSkill, (v) => { botSkill = v; }));

  // --- personaje ---
  const stage = h('canvas', { class: 'stage', 'aria-hidden': 'true' });
  const d = { name: h('h2'), title: h('p', { class: 'd-title' }), role: h('span', { class: 'd-role' }), diff: h('span', { class: 'd-diff' }), lore: h('p', { class: 'd-lore' }) };
  const abil = (k) => { const a = { ico: h('span', { class: 'ab-ico' }), name: h('h3'), cost: h('span', { class: 'ab-cost' }), desc: h('p') }; a.el = h('div', { class: 'ab' }, a.ico, h('div', {}, h('div', { class: 'ab-head' }, h('kbd', { class: 'key' }, k), a.name, a.cost), a.desc)); return a; };
  const q = abil('Q'), x = abil('X');
  const detail = h('aside', { class: 'detail' }, d.role, d.name, d.title, d.lore, q.el, x.el, h('p', { class: 'd-foot' }, h('span', {}, 'Dificultad'), d.diff));

  const preview = (id) => {
    if (!id || focus === id) return;
    focus = id; api.previewChar?.(id);
    const c = CHARS[id];
    detail.style.setProperty('--c', c.color); el.style.setProperty('--cc', c.color);
    setText(d.name, c.name); setText(d.title, c.title); setText(d.role, c.role); setText(d.lore, c.lore);
    setHtml(d.diff, [1, 2, 3].map((n) => `<i class="${n <= c.difficulty ? 'on' : ''}"></i>`).join(''));
    setAttr(d.diff, 'aria-label', `${c.difficulty} de 3`);
    setHtml(q.ico, icon(id + '_q')); setText(q.name, c.q.name); setText(q.cost, `${c.q.cd} s`); setText(q.desc, c.q.desc);
    setHtml(x.ico, icon(id + '_x')); setText(x.name, c.ult.name); setText(x.cost, `${c.ult.cost} de carga`); setText(x.desc, c.ult.desc);
    for (const t of tiles) setClass(t.el, 'focus', t.id === id);
  };
  const tiles = CHAR_IDS.map((id) => {
    const who = h('span', { class: 'tile-who' });
    const t = { id, who };
    t.el = h('button', { class: 'tile', type: 'button', style: { '--c': CHARS[id].color }, onmouseenter: () => preview(id), onfocus: () => preview(id),
      onmouseleave: () => picked && preview(picked),
      onclick: () => {
        const o = L.players.find((p) => p.char === id);
        if (o && o.id !== myId) return api.sound?.('error');
        if (o) return;
        api.sound?.('click'); api.setChar(id);
      } }, h('span', { class: 'tile-ico', html: icon(id) }), h('span', { class: 'tile-name' }, CHARS[id].name), who);
    return t;
  });

  const ready = h('button', { class: 'btn big ready', type: 'button', onclick: () => { api.sound?.('ready'); api.setReady(!me()?.ready); } });
  const start = h('button', { class: 'btn primary big', type: 'button', onclick: () => (startBlock(L) ? api.sound?.('error') : api.start()) }, 'Empezar');
  const why = h('p', { class: 'why', role: 'status' });

  const el = h('section', { class: 'screen lobby', hidden: true },
    h('header', { class: 'lob-top' }, h('div', { class: 'lob-logo', html: logo('small') }),
      h('div', { class: 'room' }, codeLbl, codeEl, copy),
      h('button', { class: 'link', type: 'button', onclick: () => ctx.modal('how') }, 'Cómo se juega'),
      h('button', { class: 'link', type: 'button', onclick: () => ctx.modal('settings') }, 'Ajustes'),
      h('button', { class: 'link', type: 'button', onclick: () => api.leave() }, 'Salir')),
    h('div', { class: 'lob-left' }, h('ul', { class: 'seats' }, seats.map((s) => s.el)), h('div', { class: 'rules' }, game.el, mode.el, wins.el, skill.el)),
    stage, detail,
    h('footer', { class: 'lob-foot' }, h('div', { class: 'tiles', role: 'group', 'aria-label': 'Personajes' }, tiles.map((t) => t.el)), h('div', { class: 'go' }, why, h('div', { class: 'go-btns' }, ready, start))));

  function draw() {
    const host = isHost(), coop = L.game === 'vigil', teams = L.mode === 'teams' && !coop, mine = me();
    setText(codeLbl, L.code || L.connecting ? 'Sala' : 'Práctica sin conexión'); setText(codeEl, L.code || (L.connecting ? '…' : '')); show(copy, L.code);
    seats.forEach((s, i) => {
      const p = L.players[i];
      s.id = p?.id ?? null;
      setClass(s.el, 'empty', !p); setClass(s.el, 'me', p?.id === myId);
      setVar(s.el, '--c', teams && p ? DUO_COLORS[p.team] : TEAM_COLORS[i]);
      show(s.add, !p && host); show(s.kick, p && host && p.id !== myId); show(s.team, p && teams); setAttr(s.team, 'disabled', !(host || p?.id === myId));
      if (!p) {
        setHtml(s.emblem, ''); setText(s.name, host ? '' : 'Plaza libre'); setText(s.sub, ''); setText(s.state, ''); show(s.state, false);
        return;
      }
      setHtml(s.emblem, icon(p.char || (p.bot ? 'bot' : 'user')));
      setText(s.name, p.name);
      const place = teams || L.game !== 'classic' ? '' : CORNER_NAMES[i];
      setText(s.sub, [p.char ? CHARS[p.char].name : p.bot ? '' : 'Eligiendo…', p.bot ? 'Bot ' + (SKILLS[p.skill] ?? SKILLS[1]).toLowerCase() : p.id === L.hostId ? 'Anfitrión' : place].filter(Boolean).join(' · '));
      const ok = p.bot || p.ready;
      show(s.state, true); setHtml(s.state, ok ? icon('check') : ''); setAttr(s.state, 'title', ok ? 'Listo' : 'Aún no está listo'); setClass(s.state, 'ok', ok);
      setText(s.team, COLOR_NAMES[p.team]); setAttr(s.team, 'title', 'Cambiar a ' + DUO_NAMES[p.team ? 0 : 1]);
      setAttr(s.kick, 'aria-label', 'Quitar a ' + p.name); setAttr(s.kick, 'title', 'Quitar a ' + p.name);
    });
    game.seg.draw(); mode.seg.draw(); wins.seg.draw(); skill.seg.draw();
    for (const r of [game, mode, wins]) { show(r.seg.el, host); show(r.val, !host); }
    show(skill.el, host); show(mode.el, !coop); show(wins.el, !coop);
    setText(game.val, GAMES[L.game].name); setText(gameDesc, GAMES[L.game].desc);
    setText(mode.val, teams ? 'Equipos' : 'Todos contra todos'); setText(wins.val, String(L.wins));
    for (const t of tiles) {
      const o = L.players.find((p) => p.char === t.id), other = o && o.id !== myId;
      setClass(t.el, 'mine', o && !other); setClass(t.el, 'taken', other); setAttr(t.el, 'aria-disabled', other ? 'true' : false); setAttr(t.el, 'aria-pressed', String(!!o && !other));
      setText(t.who, other ? o.name : o ? 'Tú' : CHARS[t.id].role);
    }
    const block = startBlock(L);
    setText(ready, mine?.ready ? 'No estoy listo' : 'Estoy listo'); setAttr(ready, 'disabled', !mine?.char); setClass(ready, 'primary', !!mine?.char && !mine.ready);
    show(start, host); setAttr(start, 'aria-disabled', block ? 'true' : false); setClass(start, 'primary', !block);
    setText(why, !mine?.char ? 'Elige un personaje. No se pueden repetir.' : block || (host ? (coop && L.players.length === 1 ? 'Puedes empezar en solitario o sumar aliados.' : 'Todo listo.') : 'Esperando a que el anfitrión empiece.'));
  }
  return {
    el, stage,
    set(l, id) {
      L = l; myId = id;
      const c = me()?.char || null;
      if (c && c !== picked) { picked = c; preview(c); }
      if (!focus) preview(CHAR_IDS.find((k) => !L.players.some((p) => p.char === k)) || CHAR_IDS[0]);
      draw();
    },
    leave() { focus = null; picked = null; },
  };
}
