// Sala: vestíbulo + partida. El host tiene la verdad; los invitados mandan acciones y reciben snapshots.
// El propio host consume su partida por el mismo camino que los demás (bucle local), así hay un solo código.
import { openRoom } from './transport.js';
import { startTicker } from './ticker.js';
import { diff, patch } from './delta.js';
import { Match } from '../core/match.js';
import { BotBrain } from '../core/bots.js';
import { makeRng } from '../core/rng.js';
import { CHAR_IDS, MAX_PLAYERS, TICK, NET_HZ, GAMES, MAZE } from '../core/config.js';

const BOT_NAMES = ['Ícaro', 'Dédalo', 'Ariadna', 'Teseo', 'Minos', 'Pasífae'];
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
const myCid = () => {
  let c = sessionStorage.getItem('maze.cid');
  if (!c) { c = 'u' + Math.random().toString(36).slice(2, 10); sessionStorage.setItem('maze.cid', c); }
  return c;
};
const clean = (s) => String(s ?? '').replace(/[<>&"']/g, '').trim().slice(0, 14) || 'Jugador';

export class Session {
  /** cb: lobby(L), start(), snap(S), events([]), closed(motivo) */
  constructor(cb) { this.cb = cb; this.id = myCid(); }

  // ---------- abrir ----------
  host(name, { offline = false, game = 'classic' } = {}) {
    this.isHost = true; this.offline = offline;
    this.peers = new Map(); // peerId -> cid
    this.L = { code: offline ? null : newCode(), hostId: this.id, game, mode: 'ffa', wins: game === 'maze' ? MAZE.wins : game === 'vigil' ? 1 : 3, playing: false, players: [this.seat(this.id, clean(name))] };
    if (!offline) {
      this.net = openRoom(this.L.code, {
        hi: (m, peer) => this.onHi(m, peer),
        act: (m, peer) => { const id = this.peers.get(peer); if (id) this.act(id, m); },
        st: (m, peer) => { const id = this.peers.get(peer); if (id) this.match?.setState(id, m); },
        cmd: (m, peer) => { const id = this.peers.get(peer); if (id) this.match?.cmd(id, m); },
        full: (_, peer) => this.sendFull(peer),
        leave: (peer) => this.onLeave(peer),
      });
    }
    this.pushLobby();
  }
  join(name, code) {
    this.isHost = false; this.name = clean(name);
    this.net = openRoom(code, {
      join: (peer) => this.net.send.hi({ cid: this.id, name: this.name }, peer),
      lobby: (L, peer) => {
        this.hostPeer = peer; clearTimeout(this.timer);
        const was = this.L; this.L = L; this.cb.lobby(L);
        if (L.playing && !was?.playing) { this.S = null; this.cb.start(); this.net.send.full(1, peer); }
        if (!L.playing && was?.playing) this.cb.lobbyAgain?.();
      },
      snap: (m, peer) => {
        if (peer !== this.hostPeer) return;
        if (m.f) { this.S = m.f; this.n = m.n; }
        else if (!this.S || m.n !== this.n + 1) { if (!this.asked || performance.now() - this.asked > 500) { this.asked = performance.now(); this.net.send.full(1, peer); } return; }
        else { this.S = patch(this.S, m.d); this.n = m.n; }
        this.cb.snap(this.S);
      },
      ev: (m, peer) => { if (peer === this.hostPeer && this.S) this.cb.events(m); },
      no: (m) => this.fail(m.why),
      leave: (peer) => { if (peer === this.hostPeer) this.fail('El anfitrión ha salido y la sala se ha cerrado.'); },
    });
    this.timer = setTimeout(() => this.fail('No encuentro esa sala. Revisa el código y que quien la creó siga dentro. Si persiste, prueba con otra red.'), 25000);
  }
  fail(why) { if (this.closed) return; this.leave(); this.cb.closed(why); }
  leave() {
    this.closed = true; clearTimeout(this.timer); this.stopTick?.(); this.stopTick = null;
    this.net?.close(); this.match = null;
  }

  // ---------- vestíbulo (host) ----------
  seat(id, name, extra = {}) { return { id, name, char: null, team: this.L && this.L.players.filter((p) => p.team === 0).length >= 2 ? 1 : 0, ready: false, bot: false, skill: 1, on: true, ...extra }; }
  onHi(m, peer) {
    const cid = String(m.cid).slice(0, 20);
    let p = this.L.players.find((o) => o.id === cid && !o.bot);
    if (!p) {
      const bot = this.L.playing ? null : this.L.players.find((o) => o.bot);
      if (this.L.players.length >= MAX_PLAYERS && bot) this.L.players.splice(this.L.players.indexOf(bot), 1); // un amigo desplaza a un bot
      if (this.L.playing || this.L.players.length >= MAX_PLAYERS) { this.net.send.no({ why: this.L.playing ? 'La partida ya ha empezado.' : 'La sala está llena.' }, peer); return; }
      let name = clean(m.name), n = 2;
      while (this.L.players.some((o) => o.name === name)) name = clean(m.name).slice(0, 12) + n++;
      p = this.seat(cid, name); this.L.players.push(p);
    }
    this.peers.set(peer, cid); p.on = true;
    if (this.match) { const mp = this.match.byId.get(cid); if (mp) { mp.bot = false; this.brains.delete(cid); } }
    this.pushLobby();
  }
  onLeave(peer) {
    const id = this.peers.get(peer);
    if (!id) return;
    this.peers.delete(peer);
    if ([...this.peers.values()].includes(id)) return; // recargó la página y ya volvió
    const p = this.L.players.find((o) => o.id === id);
    if (!p) return;
    if (this.match) { // un bot ocupa su sitio; si vuelve, lo recupera
      p.on = false;
      const mp = this.match.byId.get(id);
      if (mp) { mp.bot = true; this.addBrain(mp); }
    } else this.L.players.splice(this.L.players.indexOf(p), 1);
    this.pushLobby();
  }
  pushLobby() {
    const L = structuredClone(this.L);
    this.net?.send.lobby(L);
    this.cb.lobby(L);
  }
  /** Acción de vestíbulo. Invitados: viaja al host. */
  do(m) { if (this.isHost) this.act(this.id, m); else if (this.hostPeer) this.net.send.act(m, this.hostPeer); }
  act(id, m) {
    const L = this.L, p = L.players.find((o) => o.id === id), host = id === L.hostId;
    if (!p || L.playing) return;
    const q = L.players.find((o) => o.id === m.id);
    switch (m.a) {
      case 'char': if (m.v === null || (CHAR_IDS.includes(m.v) && !L.players.some((o) => o.char === m.v && o !== p))) { p.char = m.v; if (!m.v) p.ready = false; } break;
      case 'ready': p.ready = !!m.v && !!p.char; break;
      case 'team': if ((host || q === p) && q && (m.v === 0 || m.v === 1)) q.team = m.v; break;
      case 'mode': if (host && ['ffa', 'teams'].includes(m.v)) L.mode = m.v; break;
      case 'game': if (host && Object.hasOwn(GAMES, m.v) && m.v !== L.game) { L.game = m.v; L.wins = m.v === 'maze' ? MAZE.wins : m.v === 'vigil' ? 1 : 3; } break; // cada juego tiene su duración natural
      case 'wins': if (host) L.wins = Math.max(1, Math.min(5, m.v | 0)); break;
      case 'bot': if (host && L.players.length < MAX_PLAYERS) {
        const n = BOT_NAMES.filter((b) => !L.players.some((o) => o.name === b));
        L.players.push(this.seat('b' + Math.random().toString(36).slice(2, 8), n[Math.floor(Math.random() * n.length)], { bot: true, ready: true, skill: Math.max(0, Math.min(2, m.v ?? 1)) }));
      } break;
      case 'kick': if (host && q && q !== p) {
        L.players.splice(L.players.indexOf(q), 1);
        for (const [peer, cid] of this.peers) if (cid === q.id) { this.peers.delete(peer); this.net.send.no({ why: 'El anfitrión te ha sacado de la sala.' }, peer); }
      } break;
      case 'start': if (host) return this.start();
    }
    this.pushLobby();
  }
  startProblem() {
    const P = this.L.players, coop = this.L.game === 'vigil'; // La Vigilia se puede jugar en solitario
    if (P.length < 2 && !coop) return 'Hacen falta al menos 2 jugadores (o añade bots).';
    if (P.some((p) => !p.bot && (!p.char || (!p.ready && p.id !== this.L.hostId)))) return 'Falta gente por elegir personaje o estar lista.';
    if (!coop && this.L.mode === 'teams' && (![0, 1].every((t) => P.some((p) => p.team === t)) || [0, 1].some((t) => P.filter((p) => p.team === t).length > 2))) return 'Cada equipo necesita 1 o 2 jugadores.';
    return null;
  }

  // ---------- partida (host) ----------
  start() {
    const why = this.startProblem();
    if (why) { this.cb.toast?.(why); return; }
    const free = CHAR_IDS.filter((c) => !this.L.players.some((p) => p.char === c)).sort(() => Math.random() - 0.5);
    this.match = new Match({
      seed: Math.floor(Math.random() * 2 ** 31), game: this.L.game, mode: this.L.mode, wins: this.L.wins,
      players: this.L.players.map((p) => ({ id: p.id, name: p.name, char: p.char || free.pop(), team: p.team, bot: p.bot, skill: p.skill })),
    });
    this.brains = new Map();
    for (const p of this.match.players) if (p.bot) this.addBrain(p);
    this.L.playing = true; this.sent = null; this.n = 0;
    this.pushLobby(); this.cb.start();
    let last = performance.now(), acc = 0, net = 0;
    this.stopTick?.();
    this.stopTick = startTicker(60, () => {
      const now = performance.now(); acc += Math.min(0.5, (now - last) / 1000); last = now;
      while (acc >= 1 / TICK) {
        acc -= 1 / TICK; net += 1 / TICK;
        for (const b of this.brains.values()) b.update(1 / TICK);
        this.match.update(1 / TICK);
      }
      const ev = this.match.drainEvents();
      if (net >= 1 / NET_HZ || ev.length) { net = Math.max(0, Math.min(net - 1 / NET_HZ, 1 / NET_HZ)); this.pushSnap(); }
      if (ev.length) { this.net?.send.ev(ev); this.cb.events(structuredClone(ev)); }
    });
  }
  addBrain(p) { this.brains.set(p.id, new BotBrain(this.match, p.id, p.skill ?? 1, makeRng((Math.random() * 2 ** 31) | 0))); }
  pushSnap() {
    const S = this.match.snapshot();
    if (this.peers.size) {
      if (!this.sent) this.net.send.snap({ n: ++this.n, f: S });
      else this.net.send.snap({ n: ++this.n, d: diff(this.sent, S) ?? {} });
      this.sent = S;
    } else this.sent = null;
    this.cb.snap(structuredClone(S));
  }
  sendFull(peer) { if (this.match && this.sent) this.net.send.snap({ n: this.n, f: this.sent }, peer); }
  /** Volver al vestíbulo tras la partida. */
  toLobby() {
    if (!this.isHost) return;
    this.stopTick?.(); this.stopTick = null; this.match = null;
    this.L.playing = false;
    this.L.players = this.L.players.filter((p) => p.on || p.bot);
    for (const p of this.L.players) p.ready = p.bot;
    this.pushLobby(); this.cb.lobbyAgain?.();
  }

  // ---------- partida (cualquiera) ----------
  sendState(s) { if (this.isHost) this.match?.setState(this.id, s); else this.net.send.st(s, this.hostPeer); }
  sendCmd(c) { if (this.isHost) this.match?.cmd(this.id, c); else this.net.send.cmd(c, this.hostPeer); }
}
