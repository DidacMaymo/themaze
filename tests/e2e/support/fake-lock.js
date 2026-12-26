// Captura de puntero simulada: los navegadores de prueba NUNCA capturan ni mueven el ratón real de quien los lanza.
export const fakeLock = () => {
  let el = null;
  const set = (v) => { el = v; document.dispatchEvent(new Event('pointerlockchange')); };
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el });
  Element.prototype.requestPointerLock = function () { queueMicrotask(() => set(this)); return Promise.resolve(); };
  Document.prototype.exitPointerLock = () => queueMicrotask(() => set(null));
};
