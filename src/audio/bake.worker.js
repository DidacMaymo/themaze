import { JOBS, bake } from './bake.js';
for (const j of JOBS) { const r = bake(j); self.postMessage(r, r.chs.map((c) => c.buffer)); }
self.postMessage({ done: true });
