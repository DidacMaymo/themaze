// Teclado y ratón. Con el puntero capturado, Chrome en Windows manda a veces un salto enorme y falso: se descarta.
const SPIKE = 200, RATIO = 6;
export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.keys = new Set(); this.dx = this.dy = 0; this.fire = this.ads = false; this.clicked = false;
    this.on = {}; this.prev = 0; this.held = false; this.enabled = false;
    addEventListener('keydown', (e) => {
      if (e.target.matches?.('input, textarea')) return;
      if (this.enabled && ['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code); if (this.enabled) this.on.key?.(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (this.enabled) this.on.keyup?.(e.code); });
    addEventListener('blur', () => this.release());
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      const m = Math.hypot(e.movementX, e.movementY);
      if (m > SPIKE && m > this.prev * RATIO && !this.held) { this.held = true; return; }
      this.held = false; this.prev = m; this.dx += e.movementX; this.dy += e.movementY;
    });
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.fire = this.clicked = true;
      if (e.button === 2) this.ads = true;
    });
    document.addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.ads = false; });
    document.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.locked) this.on.wheel?.(Math.sign(e.deltaY)); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (!this.locked) this.release(); this.on.lock?.(this.locked); });
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  release() { this.keys.clear(); this.fire = this.ads = this.clicked = false; this.dx = this.dy = this.prev = 0; }
  async lock() {
    if (this.locked) return true;
    try { await this.canvas.requestPointerLock({ unadjustedMovement: true }); } catch { try { await this.canvas.requestPointerLock(); } catch { return false; } }
    return true;
  }
  unlock() { if (this.locked) document.exitPointerLock(); }
  down(...c) { return c.some((k) => this.keys.has(k)); }
  mouse() { const m = [this.dx, this.dy]; this.dx = this.dy = 0; return m; }
  click() { const c = this.clicked; this.clicked = false; return c; }
}
