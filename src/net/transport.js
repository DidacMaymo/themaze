// Transporte P2P. Trystero usa relays públicos de Nostr SOLO para que los navegadores se encuentren;
// después los datos van directos y cifrados entre ellos (WebRTC).
import { joinRoom } from 'trystero';

const APP_ID = 'the-maze-v1';
// Si una red no conecta (NAT estricto, 4G, universidad), aquí va un servidor TURN:
// [{ urls: 'turn:...', username: '...', credential: '...' }]. Ver docs/ROADMAP.md
const TURN = [];
const CHANNELS = ['hi', 'lobby', 'act', 'st', 'cmd', 'snap', 'ev', 'full', 'no'];

export function openRoom(code, on) {
  const room = joinRoom({ appId: APP_ID, ...(TURN.length ? { turnConfig: TURN } : {}) }, code);
  const send = {};
  for (const name of CHANNELS) {
    const a = room.makeAction(name);
    a.onMessage((data, ctx) => on[name]?.(data, ctx.peerId));
    send[name] = (data, target) => a.send(data, target ? { target } : undefined).catch(() => {});
  }
  room.onPeerJoin(({ peerId }) => on.join?.(peerId));
  room.onPeerLeave(({ peerId }) => on.leave?.(peerId));
  room.onError((e) => { console.warn('[red]', e.code, e.message); on.error?.(e); });
  return { send, ping: (id) => room.ping(id).catch(() => null), close: () => room.leave().catch(() => {}) };
}
