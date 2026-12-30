// Mide La Vigilia con bots: node tools/vigil-sim.mjs [partidas] [jugadores] [nivel]
import { Match } from '../src/core/match.js';
import { BotBrain } from '../src/core/bots.js';
import { CHAR_IDS } from '../src/core/config.js';

const [n = 8, players = 4, skill = 1] = process.argv.slice(2).map(Number), out = [];
for (let i = 0; i < n; i++) {
  const m = new Match({ seed: 100 + i * 37, game: 'vigil', players: Array.from({ length: players }, (_, k) => ({ id: 'p' + k, name: 'B' + k, char: CHAR_IDS[(i + k) % 6], bot: true, skill })) });
  const brains = m.players.map((p) => new BotBrain(m, p.id, skill)), waves = {}, drops = {}; let since = 0, money = 0;
  while (m.phase !== 'matchEnd' && m.now < 3600) {
    for (const b of brains) b.update(1 / 30);
    m.update(1 / 30);
    for (const e of m.drainEvents()) { if (e.t === 'wave') since = m.now; if (e.t === 'waveEnd') { waves[e.n] = Math.round(m.now - since); money ||= e.n >= 5 ? m.players.reduce((a, p) => a + p.money, 0) : 0; } if (e.t === 'boon') drops[e.k] = (drops[e.k] || 0) + 1; }
  }
  out.push(m.mobs.wave);
  console.log(`#${i} oleada ${m.mobs.wave} · ${Math.round(m.now)} s · sellos ${m.watch.doors.join('')} · llama ${m.watch.flame} · bajas ${m.players.map((p) => p.stats.mob)} · caídas ${m.players.map((p) => p.stats.d)} · armas ${m.players.map((p) => (p.primary || '-') + (p.forged.primary ? '*' : ''))} · dones ${JSON.stringify(drops)}\n   duración por oleada ${Object.values(waves).join(' ')}${m.now >= 3600 ? '  (cortada a la hora)' : ''}`);
}
out.sort((a, b) => a - b); console.log(`mediana: oleada ${out[out.length >> 1]} (de ${out[0]} a ${out.at(-1)})`);
