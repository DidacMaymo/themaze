import { expect, test } from 'vitest';
import { diff, patch } from '../../src/net/delta.js';
import { Match } from '../../src/core/match.js';

test('delta: aplicar las diferencias reproduce cada snapshot, y ocupa mucho menos', () => {
  const chars = ['mora', 'brann', 'nox', 'iria'];
  const m = new Match({ seed: 5, rules: { firstBuyTime: 0.1 }, players: chars.map((char, i) => ({ id: 'p' + i, name: 'n' + i, char })) });
  let host = m.snapshot(), client = JSON.parse(JSON.stringify(host)), full = 0, sent = 0;
  for (let i = 0; i < 600; i++) {
    m.update(1 / 20);
    const p = m.players[i % 4];
    if (p.alive) { p.x += 0.1; p.yaw += 0.05; }
    if (i % 90 === 0) { p.ult = 200; p.cd = 0; m.cmd(p.id, { c: i % 180 ? 'x' : 'q', yaw: 1 }); }
    if (i === 300) m.damage(m.players[0], 500, m.players[1], 'pulse');
    const S = m.snapshot(), d = JSON.stringify(diff(host, S) ?? {});
    sent += d.length; full += JSON.stringify(S).length;
    client = patch(client, JSON.parse(d)); host = S;
    expect(client).toEqual(JSON.parse(JSON.stringify(S)));
  }
  expect(sent).toBeLessThan(full * 0.35);
  console.log('bytes por snapshot', Math.round(sent / 600), 'frente a', Math.round(full / 600));
});

test('delta: el Super Maze, con sus criaturas, también viaja ligero', () => {
  const m = new Match({ seed: 5, game: 'maze', rules: { firstBuyTime: 0.1 }, players: ['mora', 'brann', 'nox', 'iria'].map((char, i) => ({ id: 'p' + i, name: 'n' + i, char })) });
  let host = m.snapshot(), client = JSON.parse(JSON.stringify(host)), sent = 0; const n = 400;
  for (let i = 0; i < n; i++) {
    m.update(1 / 20);
    m.players.forEach((p, k) => { if (p.alive) { p.x = [40, -40, 40, -40][k] + Math.sin(i / 9); p.z = [40, 40, -40, -40][k]; p.hp = 100; } });
    const S = m.snapshot(), d = JSON.stringify(diff(host, S) ?? {}); sent += d.length; client = patch(client, JSON.parse(d)); host = S;
    expect(client).toEqual(JSON.parse(JSON.stringify(S)));
  }
  expect(m.mobs.alive().length).toBeGreaterThan(4); console.log('Super Maze: bytes por snapshot', Math.round(sent / n)); expect(sent / n).toBeLessThan(1600);
});
