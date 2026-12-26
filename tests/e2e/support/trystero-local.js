// Solo tests: Trystero contra el relay local en vez de los públicos.
import { joinRoom as join } from '@trystero-p2p/ws-relay';
export const joinRoom = (config, room) => join({ ...config, relayConfig: { urls: ['ws://localhost:8787'] } }, room);
