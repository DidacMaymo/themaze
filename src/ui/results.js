// Marcador (Tab) y final de partida.
import { CHARS, PERKS } from '../core/config.js';
import { roman } from '../core/vigil.js';
import { playerColor, playerById, DUO_NAMES } from '../core/view.js';
import { h, setText, money } from './dom.js';
import { icon } from './icons.js';

const rank = (S) => [...S.players].sort((a, b) => b.wins - a.wins || b.stats.esc - a.stats.esc || b.stats.k - a.stats.k || b.stats.dmg - a.stats.dmg);
/** La Vigilia: sin rivales, cuentan los Perdidos y los rescates. */
const merit = (S) => [...S.players].sort((a, b) => b.stats.mob - a.stats.mob || b.stats.dmg - a.stats.dmg);
const HEADS = { classic: ['Rondas', 'Sigilos', 'Bajas', 'Muertes', 'Daño', 'Óbolos'], maze: ['Rondas', 'Monstruos', 'Bajas', 'Muertes', 'Daño', 'Óbolos'], vigil: ['Ofrendas', 'Perdidos', 'A la máscara', 'Caídas', 'Daño', 'Óbolos'] };
const pips = (S, p) => Array.from({ length: S.wins }, (_, n) => `<i class="${n < p.wins ? 'on' : ''}"></i>`).join('');

export function createScoreboard() {
  const title = h('h2'), body = h('tbody');
  const el = h('section', { class: 'screen score', hidden: true }, h('div', { class: 'score-box' }, h('header', {}, title, h('span', { class: 'lbl sub' })),
    h('table', {}, h('thead', {}, h('tr', {}, ['Jugador', 'Rondas', 'Sigilos', 'Bajas', 'Muertes', 'Daño', 'Óbolos'].map((t) => h('th', { scope: 'col' }, t)))), body)));
  const sub = el.querySelector('.sub'), heads = [...el.querySelectorAll('th')].slice(1);
  let sig = '';
  return {
    el,
    update({ S, me }) {
      const vg = S.game === 'vigil'; setText(title, vg ? (S.wave.n ? `Oleada ${roman(S.wave.n)}` : 'La Vigilia') : `Ronda ${S.round}`); setText(sub, vg ? 'Todos en el mismo bando' : `Gana quien escape ${S.wins} veces`);
      const mz = S.game === 'maze'; heads.forEach((t, i) => setText(t, HEADS[S.game][i]));
      const s = S.players.map((p) => [p.wins, p.sigils, p.stats.mob, p.alive, p.marked, p.stats.k, p.stats.d, p.stats.dmg, p.money, p.down > 0, p.perks?.join()].join()).join('|') + S.round;
      if (s === sig) return; sig = s;
      const list = vg ? merit(S) : rank(S); if (S.mode === 'teams') list.sort((a, b) => b.wins - a.wins || a.team - b.team);
      body.replaceChildren(...list.map((p) => h('tr', { class: (p.id === me.id ? 'me ' : '') + (p.alive ? '' : 'out'), style: { '--c': playerColor(S, p) } },
        h('td', {}, h('div', { class: 'who' }, h('span', { class: 'chip-ico', html: icon(p.alive ? p.char : 'skull') }), h('div', {}, h('b', {}, p.name), h('small', {}, CHARS[p.char].name + (p.bot ? ' · bot' : '') + (p.marked ? ' · marcado' : '') + (p.down > 0 ? ' · en el suelo' : ''))))),
        h('td', {}, vg ? h('span', { class: 'perks', html: p.perks.map((k) => `<i style="color:${PERKS[k].color}">${icon(PERKS[k].icon)}</i>`).join('') }) : h('span', { class: 'pips', html: pips(S, p), title: `${p.wins} de ${S.wins}` })),
        h('td', { class: 'g', html: mz || vg ? String(p.stats.mob) : p.sigils ? icon('sigil') + p.sigils : '0' }),
        h('td', {}, String(vg ? p.stats.head || 0 : p.stats.k)), h('td', {}, String(p.stats.d)), h('td', {}, String(p.stats.dmg)), h('td', {}, p.team === me.team ? money(p.money) : '—'))));
    },
  };
}

export function createEnd(ctx) {
  const { api } = ctx;
  const title = h('h1'), sub = h('p', { class: 'end-sub' }), pod = h('ol', { class: 'podium' }), wait = h('p', { class: 'why' });
  const again = h('button', { class: 'btn primary big', type: 'button', onclick: () => api.rematch() }, 'Revancha');
  const el = h('section', { class: 'screen end', hidden: true }, h('header', {}, title, sub), pod,
    h('footer', {}, wait, again, h('button', { class: 'btn big', type: 'button', onclick: () => api.leave() }, 'Salir')));
  return {
    el,
    /** Fin de La Vigilia: hasta dónde llegasteis y si es vuestra mejor marca. */
    vigil(S, me) {
      const n = Math.max(1, S.wave.n), best = +(localStorage.getItem('maze.vigil') || 0), list = merit(S), solo = list.length === 1, top = (k) => Math.max(1, ...list.map((p) => p.stats[k] || 0)); if (n > best) try { localStorage.setItem('maze.vigil', n); } catch { /* modo privado */ }
      el.dataset.tone = n > best ? 'gold' : 'bad'; el.classList.add('coop'); title.textContent = `Oleada ${roman(n)}`;
      sub.textContent = (solo ? 'Los Perdidos te han hecho uno de los suyos. ' : 'Los Perdidos os han hecho de los suyos. ') + (n > best || !best ? 'Es tu mejor marca.' : `Tu mejor marca: ${roman(best)}.`);
      pod.replaceChildren(...list.map((p, i) => h('li', { class: p.id === me.id ? 'me' : '', style: { '--c': playerColor(S, p), '--h': solo ? 2 : [3, 2, 1.4, 1][i], '--i': i } },
        h('span', { class: 'pod-ico', html: icon(p.char) }), h('b', {}, p.name), h('small', {}, CHARS[p.char].name),
        h('div', { class: 'pod-block' }, h('dl', {}, [['Perdidos', 'mob'], ['A la máscara', 'head'], ['Rescates', 'raise'], ['Caídas', 'd'], ['Daño', 'dmg']].map(([l, k]) => h('div', { class: k !== 'd' && p.stats[k] > 0 && p.stats[k] === top(k) ? 'best' : '' }, h('dt', {}, l), h('dd', {}, String(p.stats[k] || 0)))))))));
      again.hidden = !ctx.isHost; wait.textContent = ctx.isHost ? '' : 'Esperando a que el anfitrión pida la revancha.';
    },
    set({ S, me }) {
      if (S.game === 'vigil') return this.vigil(S, me);
      el.classList.remove('coop');
      const list = rank(S), w = playerById(S, S.winner) || list[0], teams = S.mode === 'teams', won = w.team === me.team;
      el.dataset.tone = won ? 'gold' : 'bad';
      title.textContent = teams ? `Gana ${DUO_NAMES[w.team]}` : won ? 'El laberinto es tuyo' : `${w.name} vence al laberinto`;
      const n = `${S.round} ronda${S.round === 1 ? '' : 's'}`;
      sub.textContent = won ? `${teams ? 'Habéis' : 'Has'} escapado más que nadie en ${n}.` : `${w.wins} huidas en ${n}. La próxima puede ser tuya.`;
      if (teams) list.sort((a, b) => b.wins - a.wins || a.team - b.team || b.stats.k - a.stats.k);
      else list.sort((a, b) => (b.id === w.id) - (a.id === w.id));
      const top = (k) => Math.max(1, ...S.players.map((p) => p.stats[k]));
      pod.replaceChildren(...list.map((p, i) => h('li', { class: p.id === me.id ? 'me' : '', style: { '--c': playerColor(S, p), '--h': teams ? (p.team === w.team ? 3 : 1) : [3, 2, 1, 0.5][i], '--i': i } },
        h('span', { class: 'pod-ico', html: icon(p.char) }), h('b', {}, p.name), h('small', {}, CHARS[p.char].name),
        h('div', { class: 'pod-block' }, h('span', { class: 'pips', html: pips(S, p) }),
          h('dl', {}, [['Huidas', 'esc'], S.game === 'maze' ? ['Monstruos', 'mob'] : ['Sigilos', 'sig'], ['Bajas', 'k'], ['Muertes', 'd'], ['Daño', 'dmg']].map(([l, k]) => h('div', { class: k !== 'd' && p.stats[k] > 0 && p.stats[k] === top(k) ? 'best' : '' }, h('dt', {}, l), h('dd', {}, String(p.stats[k])))))))));
      again.hidden = !ctx.isHost; wait.textContent = ctx.isHost ? '' : 'Esperando a que el anfitrión pida la revancha.';
    },
  };
}
