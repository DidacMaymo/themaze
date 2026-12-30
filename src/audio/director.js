// Traduce la partida (eventos y vista V) a sonidos y a estado musical. No toca WebAudio: solo usa Engine y Music.
import { db } from './dsp.js';
import { RULES, PERKS } from '../core/config.js';
import { hazardAt } from '../core/supermaze.js';

const STEP_RATE = { vesper: 1.1, brann: 0.84, iria: 1.04, kite: 1.2, mora: 0.95, nox: 1 }; // cada uno pisa distinto
const CALM = { explore: 0, collapse: 1, tension: 2, chase: 3, extract: 4 };

export class Director {
  constructor(eng, music) { this.eng = eng; this.music = music; this.scene_ = 'menu'; this.reset(); }
  reset() {
    for (const x of this.loops?.values() || []) this.eng.stop(x, 0.4);
    this.loops = new Map(); this.prev = null; this.beat = 0; this.tickN = 99; this.respN = 99; this.nades = new Set(); this.trapS = new Map(); this.reloads = new Map(); this.mstate = null; this.holdUntil = 0; this.lastHurt = -9; this.lastTox = -9;
  }
  scene(s) { this.scene_ = s; this.reset(); this.eng.muffle(false); this.music.setState(s === 'game' ? 'buy' : s === 'lobby' ? 'lobby' : 'menu'); }

  mine(V, id) { const sp = V.local?.spectating; return sp ? id === sp : id === V.me?.id; }
  at(V, id) { const p = V.S?.players?.find((o) => o.id === id) || V.S?.ents?.find((o) => o.id === id); return p ? { x: p.x, y: (p.y || 0) + 1, z: p.z } : null; }
  dist(V, p) { return Math.hypot(p.x - V.cam.x, p.z - V.cam.z); }
  /** 2D si es mío; situado si es de otro. */
  who(V, name, id, o = {}, pos) {
    if (this.mine(V, id)) return this.eng.play(name, { ...o, vol: (o.vol ?? 1) * (o.own ?? 1), key: id });
    const p = pos || this.at(V, id); return p && this.eng.play(name, { ...o, pos: p, key: id });
  }

  event(e, V) {
    const { eng } = this;
    if (!V?.S || !V.cam) return;
    if (!eng.ear) eng.setEar(V.cam, V.world); else eng.world = V.world;
    const me = V.me, my = (id) => me && id === me.id, foe = (id) => { const p = V.S.players.find((o) => o.id === id) || V.S.players.find((o) => o.id === V.S.ents.find((n) => n.id === id)?.owner); return !p || p.team !== me?.team; };
    const pos = (y = 1) => ({ x: e.x, y: (e.y || 0) + y, z: e.z });
    switch (e.t) {
      case 'step': {
        if (e.walk) return;
        this.step(V, e.id, { x: e.x, y: 0.3, z: e.z }, foe(e.id)); break;
      }
      case 'jump': this.who(V, 'jump', e.id, { own: 0.6 }); break;
      case 'land': this.who(V, 'land', e.id, { own: 0.5 }); break;
      case 'slide': this.who(V, 'slide', e.id, { own: 0.55 }); break;
      case 'walljump': this.who(V, 'walljump', e.id, { own: 0.6 }); break;
      case 'mobSpawn': if (e.k === 'lost') { if (Math.random() < 0.5) eng.play('moan', { pos: pos(1.5), key: e.id }); break; } if (e.k !== 'boss') eng.play({ hound: 'bark', shade: 'wail', gorgon: 'hiss', cyclops: 'roar' }[e.k] || 'goblin', { pos: pos(0.8), key: e.id, rate: e.k === 'cyclops' ? 1.35 : e.k === 'amphora' ? 1.5 : 1 }); break;
      case 'wave': eng.play('waveHorn'); if (e.hunter) eng.play('roar', { delay: 1.4, vol: 0.6 }); eng.duck(-7, 2); break;
      // La Vigilia
      case 'waveEnd': eng.play('hush', { delay: 0.6 }); eng.duck(-8, 2.4); break;
      case 'plank': eng.play(e.fix ? 'plankFix' : 'plankBreak', e.fix && my(e.id) ? { vol: 0.7, key: e.i } : { pos: pos(1.5), key: 'c' + e.i }); break;
      case 'open': eng.play('seal', { pos: pos(1.5) }); if (this.dist(V, e) < 30) eng.duck(-6, 1.4); break;
      case 'urn': { if (e.act === 'move') break; const u = V.world.maze.plinths[V.S.vigil.urn.at]; eng.play(e.act === 'spin' ? 'urnSpin' : 'urnGive', { pos: { x: u.x, y: 1.6, z: u.z } }); break; }
      case 'flame': eng.play('kindle'); eng.duck(-10, 3); break;
      case 'perk': this.who(V, 'offering', e.id); break;
      case 'forge': this.who(V, 'forge', e.id); break;
      case 'down': eng.play('fallen', { vol: my(e.id) ? 1 : 0.7 }); if (my(e.id)) this.stopReload(e.id); eng.duck(-8, 1.6); break;
      case 'raise': eng.play('raised', { vol: my(e.id) || my(e.by) ? 1 : 0.6 }); break;
      case 'drop': eng.play('sigil', { pos: pos(1) }); break;
      case 'boon': eng.play('boon'); eng.duck(-6, 1.4); break;
      case 'chain': { const [x, z] = e.pts.at(-1); eng.play('impact', { pos: { x, y: 1.2, z }, rate: 1.6, key: 'ch' }); break; }
      case 'ammo': if (e.all || my(e.id)) eng.play('equip', { vol: 0.8 }); break;
      case 'deny': if (my(e.id)) eng.play('ui_error'); break;
      case 'aim': eng.play({ gorgon: 'hiss', cyclops: 'beamUp' }[e.k] || 'bark', { pos: pos(1.4), key: e.id, rate: e.k === 'hound' ? 0.75 : 1 }); break;
      case 'gaze': eng.play('petrify', { pos: pos(1.6), vol: e.got.length ? 1 : 0.5 }); break;
      case 'beam': eng.play('beam', { pos: pos(1.4) }); if (this.dist(V, e) < 25) eng.duck(-6, 0.6); break;
      case 'hop': this.who(V, 'hop', e.id, { own: 0.6 }); break;
      case 'roar': eng.play('roar', { pos: pos(2), rate: e.hot ? 1.15 : 1, key: e.id }); if (this.dist(V, e) < 40) eng.duck(-7, 1.2); break;
      case 'charge': if (e.id[0] === 'g') { eng.play('bark', { pos: pos(), key: e.id, rate: 1.15 }); break; } eng.play('charge', { pos: pos(), key: e.id, follow: (X) => { const m = X.S.mobs?.find((o) => o.id === e.id); return m && { x: m.x, y: 1, z: m.z }; } }); break;
      case 'slam': eng.play('slam', { pos: pos() }); if (this.dist(V, e) < 30) eng.duck(-6, 0.6); break;
      case 'mobHit': {
        if (e.act) { const m = V.S.mobs?.find((o) => o.id === e.id); if (m) eng.play(e.k === 'boss' || e.k === 'cyclops' ? 'bossSwing' : 'goblinSwing', { pos: { x: m.x, y: 1.2, z: m.z }, key: e.id }); }
        else { if (e.by && this.mine(V, e.by)) eng.play('hit', { key: 'h', rate: e.k === 'boss' ? 0.8 : 1.1 }); eng.play('body', { pos: pos(), key: e.id }); }
        break;
      }
      case 'mobDie': eng.play(e.k === 'boss' || e.k === 'cyclops' ? 'bossDie' : e.k === 'shade' ? 'wail' : 'goblinDie', { pos: pos(), rate: { hound: 0.75, cyclops: 1.25, shade: 1.3, lost: 0.68 }[e.k] || 1 }); if (e.by && this.mine(V, e.by) && e.k === 'boss') eng.play('power', { delay: 0.6 }); break;
      case 'fire': this.fire(e, V, foe(e.id)); break;
      case 'empty': eng.play('empty'); break;
      case 'weapon': this.stopReload(e.id ?? me?.id); this.who(V, 'weapon', e.id ?? me?.id); break;
      case 'reload': this.reload(V, e.id ?? me?.id, e.w); break;
      case 'melee': this.who(V, 'melee', e.id); break;
      case 'throw': this.who(V, 'throw', e.id); break;
      case 'hit': {
        const own = e.by !== undefined && this.mine(V, e.by) && e.by !== e.id;
        if (own) eng.play(e.head ? 'head' : 'hit', { key: 'h', rate: e.head ? 1 : 0.94 + Math.min(0.2, (e.dmg || 0) / 400) });
        if (this.mine(V, e.id)) { this.lastHurt = V.time; eng.play('hurt', { vol: 0.55 + Math.min(0.45, (e.dmg || 0) / 70), key: 'd' }); } else this.who(V, 'body', e.id);
        if (e.w === 'melee') this.who(V, 'slash', e.id);
        break;
      }
      case 'kill': {
        if (this.mine(V, e.id)) { eng.play('selfDeath'); this.stopReload(e.id); } else eng.play('death', { pos: pos() });
        if (e.by && this.mine(V, e.by) && e.by !== e.id) eng.play('kill', { delay: 0.05 });
        if (e.drop > 0) eng.play('sigilDrop', { pos: pos(), delay: 0.12 });
        break;
      }
      case 'boom': eng.play('boom', { pos: pos(0.5) }); eng.duck(-8, 0.7); break;
      case 'ability': {
        const p = pos();
        if (e.char === 'vesper') { this.who(V, 'q_vesperIn', e.id, { own: 0.4 }, p); this.who(V, 'q_vesper', e.id, { own: 0.7 }, Number.isFinite(e.tx) ? { x: e.tx, y: 1, z: e.tz } : p); }
        else if (e.char === 'brann') eng.play('q_brann', { pos: Number.isFinite(e.tx) ? { x: e.tx, y: 1, z: e.tz } : p });
        else this.who(V, 'q_' + e.char, e.id, { own: 0.75 }, p);
        if (!my(e.id)) eng.duck(-6, 0.7);
        break;
      }
      case 'ult': this.who(V, 'x_' + e.char, e.id, { own: 0.8 }, pos()); eng.duck(-7, 1.8); break;
      case 'trap': eng.play('trap', this.mine(V, e.id) ? {} : { pos: pos(0.3) }); if (this.mine(V, e.by)) eng.play('ready', { delay: 0.1, vol: 2 }); break;
      case 'entDie': { const n = { wall: 'wallBreak', decoy: 'decoyPop', trap: 'trapBreak' }[e.kind]; if (n) eng.play(n, { pos: pos() }); break; }
      case 'sigil': if (this.mine(V, e.id)) eng.play('sigilMine', { rate: [1, 1, 1.122, 1.26, 1.335][Math.min(4, e.n || 1)] }); else eng.play('sigil', { pos: this.at(V, e.id) || undefined }); break;
      case 'marked': if (this.mine(V, e.id)) eng.play('markedMe'); else eng.play('marked', { pos: this.at(V, e.id) || undefined }); eng.duck(-8, 1.6); break;
      case 'gate': eng.play('gate', { pos: pos(3), delay: 0.5 }); eng.duck(-10, 4.5); break;
      case 'extractStart': this.who(V, 'extractStart', e.id); break;
      case 'escape': this.who(V, 'escape', e.id); break;
      case 'shiftWarn': eng.play('shiftWarn'); break;
      case 'shift': this.shift(V); break;
      case 'collapse': eng.play('collapse'); eng.duck(-9, 4); break;
      case 'buy': if (my(e.id)) eng.play('equip', { delay: 0.06 }); break;
      case 'healStart': this.who(V, 'healStart', e.id); break;
      case 'heal': this.who(V, 'heal', e.id); break;
      case 'pickup': this.who(V, 'pickup', e.id); break;
      case 'round': this.reset(); eng.play('round'); break;
      case 'live': eng.play('live'); eng.duck(-8, 2); break;
      case 'spawn': if (my(e.id) && V.S.phase === 'live') eng.play('spawn'); break;
      case 'roundEnd': eng.play(e.team === me?.team ? 'win' : 'lose', { delay: 0.35 }); eng.duck(-10, 3.2); break;
      case 'matchEnd': { const w = V.S.players.find((p) => p.id === e.winner); eng.play(w && w.team === me?.team ? 'matchWin' : 'matchLose'); eng.duck(-10, 4.5); break; }
    }
  }

  step(V, id, p, foe) {
    const o = V.S.players.find((q) => q.id === id) || V.S.players.find((q) => q.id === V.S.ents.find((n) => n.id === id)?.owner), rate = STEP_RATE[o?.char] || 1;
    if (this.mine(V, id)) return void this.eng.play('step', { vol: db(-14.5), rate, key: id });
    this.eng.play('step', { pos: p, rate, vol: foe ? 1 : 0.5, key: id });
    if (foe && this.dist(V, p) < 24) this.eng.duck(-10, 0.55);
  }

  fire(e, V, foe) {
    const { eng } = this, own = this.mine(V, e.id), name = 'fire_' + e.w, o = e.o ? { x: e.o[0], y: e.o[1], z: e.o[2] } : this.at(V, e.id);
    if (own) { eng.play(name, { vol: 0.72, key: e.id }); eng.duck(-5, 0.35); }
    else if (o) { eng.play(name, { pos: o, key: e.id }); if (this.dist(V, o) < 60) eng.duck(-9, 0.5); }
    let n = 0;
    for (const q of e.ends || []) {
      const p = { x: q[0], y: q[1], z: q[2] };
      if (q[6] === 'wall' && n < 2 && this.dist(V, p) < 22) { n++; eng.play('impact', { pos: p, vol: own ? 0.6 : 1 }); }
      if (foe && !own && o && n < 5) { // bala que pasa cerca
        const d = [p.x - o.x, p.y - o.y, p.z - o.z], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, k = Math.min(1, ((V.cam.x - o.x) * d[0] + (V.cam.y - o.y) * d[1] + (V.cam.z - o.z) * d[2]) / L2);
        const c = { x: o.x + d[0] * k, y: o.y + d[1] * k, z: o.z + d[2] * k };
        if (k > 0.05 && k < 0.98 && Math.hypot(c.x - V.cam.x, c.y - V.cam.y, c.z - V.cam.z) < 2) { eng.play('whiz', { pos: c, delay: 0.02 }); n = 5; }
      }
    }
  }

  reload(V, id, w) {
    if (this.reloads.get(id)?.t > V.time - 1) return;
    const p = V.S.players.find((o) => o.id === id), v = this.who(V, 'reload_' + (w || p?.weapon), id, { rate: (p?.fx?.over > 0 ? 1.2 : 1) * (p?.perks?.includes('bronze') ? PERKS.bronze.reload : 1), follow: (X) => this.at(X, id) });
    this.reloads.set(id, { v, t: V.time });
  }
  stopReload(id) { const r = this.reloads.get(id); if (r?.v) this.eng.stop(r.v, 0.05); this.reloads.delete(id); }

  shift(V) {
    this.eng.play('shiftFar'); this.eng.duck(-6, 2);
    const near = (V.world?.maze?.shifters || []).map((i) => V.world.boxes[i]).filter(Boolean).map((b) => ({ x: b.x, y: 1.5, z: b.z, d: this.dist(V, b) })).sort((a, b) => a.d - b.d).slice(0, 3);
    near.forEach((p, i) => this.eng.play('shift', { pos: p, delay: i * 0.07, vol: 1 - i * 0.2 }));
  }

  loop(key, name, { pos, vol = 1, rate = 1 } = {}) {
    this.seen.add(key); let x = this.loops.get(key); const { eng } = this;
    if (x && (x.dying || !eng.voices.includes(x) || !!x.pan !== !!pos)) { eng.stop(x); this.loops.delete(key); x = null; }
    if (!x) { x = eng.play(name, { pos, vol, rate, loop: true }); if (x) { this.loops.set(key, x); x.unit = x.base / vol; } return; }
    const t = eng.ctx.currentTime; x.base = x.unit * vol; x.s.playbackRate.setTargetAtTime(rate, t, 0.08);
    if (pos) { x.pos = pos; eng.place(x.pan, pos); } else x.g.gain.setTargetAtTime(x.base, t, 0.1);
  }

  update(V) {
    const { eng } = this;
    if (!V?.S || !V.cam || this.scene_ !== 'game') return;
    eng.update(V);
    const { S, me } = V, sp = V.local?.spectating, self = sp ? S.players.find((p) => p.id === sp) || me : me, live = S.phase === 'live', P = this.prev;
    this.seen = new Set();
    this.loop('wind', 'l_wind');
    if (live) {
      const g = S.gate >= 0 && V.world?.maze?.gates?.[S.gate]; if (g) this.loop('gate', 'l_gate', { pos: { x: g.px ?? g.x, y: 2, z: g.pz ?? g.z } });
      for (const s of S.sigils) if (!s.by && this.dist(V, s) < 14) this.loop('s' + s.id, 'l_sigil', { pos: { x: s.x, y: 1.2, z: s.z } });
      for (const p of S.players) if (p.alive && p.marked && p.extract > 0) this.loop('x' + p.id, 'l_extract', { pos: p.id === self?.id ? undefined : this.at(V, p.id), rate: (1 + p.extract * 1.1) * (p.contested ? 0.94 : 1), vol: (0.55 + p.extract * 0.45) * (p.contested ? 0.6 : 1) });
    }
    if (S.vigil && live && V.time > (this.moanT || 0)) { // la horda se oye antes de verse
      const L = S.mobs.filter((m) => m.on && m.k === 'lost' && this.dist(V, m) < 26), m = L[Math.floor(Math.random() * L.length)]; this.moanT = V.time + 0.7 + Math.random() * 1.8 / Math.max(1, L.length / 4);
      if (m) eng.play('moan', { pos: { x: m.x, y: 1.5, z: m.z }, key: m.id });
    }
    // Trampas cercanas: suenan solas con el reloj del host
    for (const h of V.world?.maze?.hazards || []) {
      if (this.dist(V, h) > 17) { this.trapS.delete(h.id); continue; }
      const s = hazardAt(h, S.clock ?? V.time), was = this.trapS.get(h.id), now = s.on ? 2 : s.warn ? 1 : 0;
      if (h.kind === 'saw') this.loop('h' + h.id, 'l_saw', { pos: { x: s.x, y: 0.6, z: s.z } });
      else { if (was !== undefined && now !== was && now) eng.play(now === 2 ? 'spikeUp' : 'spikeWarn', { pos: { x: h.x, y: 0.4, z: h.z }, key: 'h' + h.id }); this.trapS.set(h.id, now); }
    }
    for (const n of S.ents) {
      if (n.kind === 'miasma') this.loop(n.id, 'l_miasma', { pos: { x: n.x, y: 1, z: n.z }, vol: Math.min(1, n.ttl) + 0.01 });
      else if (n.kind === 'nade' && !this.nades.has(n.id)) { this.nades.add(n.id); eng.play('fuse', { pos: n, follow: (X) => X.S.ents.find((q) => q.id === n.id) }); }
    }
    for (const [k, x] of this.loops) if (!this.seen.has(k)) { eng.stop(x, 0.5); this.loops.delete(k); }

    // Recargas ajenas (llegan en la foto, no como evento)
    for (const p of S.players) { const was = P?.rel?.[p.id]; if (p.id !== me?.id && p.reloading && was === false) this.reload(V, p.id, p.weapon); else if (was && !p.reloading && !this.mine(V, p.id)) this.reloads.delete(p.id); }

    if (self) {
      // Corazón con poca vida
      if (live && self.alive && self.hp <= 35 && V.time >= this.beat) { eng.play('heart', { vol: 0.6 + 0.4 * (1 - self.hp / 35) }); this.beat = V.time + 0.62 + 0.4 * (self.hp / 35); }
      if (P && P.id === self.id) {
        if (live && self.alive && self.hp < P.hp && V.time - this.lastHurt > 0.4 && V.time - this.lastTox > 0.45) { this.lastTox = V.time; eng.play('toxic'); }
        if (self.id === me?.id && live) {
          for (const k of ['ghost', 'over', 'omni', 'blind']) if (P.fx[k] > 0 && !(self.fx[k] > 0) && self.alive) eng.play('fxEnd');
          if (P.cd > 0 && self.cd <= 0 && self.alive && P.alive) eng.play('ready');
          if (V.ultReady && !P.ultReady) eng.play('power');
        }
      }
      const me5 = Math.ceil(S.left); // últimos 5 s de compra
      if (S.phase === 'buy') { if (me5 <= 5 && me5 > 0 && me5 < this.tickN) eng.play('tick', { rate: me5 === 1 ? 1.335 : 1 }); this.tickN = me5; } else this.tickN = 99;
      const r = Math.ceil(me?.respawnIn || 0); if (me && !me.alive && live) { if (r < this.respN && r > 0 && r < RULES.respawn) eng.play('tickSoft'); this.respN = r; } else this.respN = 99;
      eng.muffle(live && !!me && !me.alive);
    }
    this.prev = { id: self?.id, hp: self?.hp, alive: self?.alive, cd: self?.cd, fx: { ...self?.fx }, ultReady: V.ultReady, rel: Object.fromEntries(S.players.map((p) => [p.id, !!p.reloading])) };
    this.pickMusic(V);
  }

  pickMusic(V) {
    const { S, me } = V; let s;
    if (S.phase === 'buy') s = 'buy';
    else if (S.phase !== 'live') { const w = S.players.find((p) => p.id === S.winner); s = w && w.team === me?.team ? 'victory' : 'defeat'; }
    else if (S.vigil) s = me?.down > 0 ? 'collapse' : S.mobs?.some((m) => m.on && m.k === 'boss') || (S.wave.n >= 15 && S.wave.left > 8) ? 'chase' : S.wave.left > 0 ? (S.wave.n > 8 ? 'chase' : S.wave.n > 3 ? 'tension' : 'collapse') : 'explore';
    else s = S.players.some((p) => p.marked && p.extract > 0) ? 'extract' : me?.marked ? 'chase' : S.players.some((p) => p.marked) ? 'tension' : S.mobs?.some((m) => m.on && m.k === 'boss' && m.st > 0 && this.dist(V, m) < 26) ? 'chase' : S.collapse > 0 || (S.game === 'maze' && S.gate >= 0) ? 'collapse' : 'explore';
    // subir de tensión es inmediato; bajar espera, para no ir a saltos
    if (s === this.mstate) this.holdUntil = V.time + 2.5;
    else if (!(CALM[s] < CALM[this.mstate]) || V.time > this.holdUntil) { this.mstate = s; this.holdUntil = V.time + 2.5; this.music.setState(s); }
  }
}
