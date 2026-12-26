// Reloj en un Worker: el navegador no lo frena aunque el host cambie de pestaña.
export function startTicker(hz, fn) {
  const src = `setInterval(()=>postMessage(0),${1000 / hz})`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const w = new Worker(url);
  w.onmessage = fn;
  return () => { w.terminate(); URL.revokeObjectURL(url); };
}
