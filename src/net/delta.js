// Snapshots por diferencias: solo viaja lo que cambia (el canal es fiable y ordenado). Baja de ~60 KB/s a ~10.
const isObj = (v) => v !== null && typeof v === 'object';

/** Cambios de a → b, o undefined si son iguales. Las listas de distinto tamaño viajan enteras: {$: [...]} */
export function diff(a, b) {
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || a.length !== b.length) return { $: b };
    const out = {};
    let any = false;
    for (let i = 0; i < b.length; i++) { const d = diffVal(a[i], b[i]); if (d !== undefined) { out[i] = d; any = true; } }
    return any ? out : undefined;
  }
  const out = {};
  let any = false;
  for (const k in b) { const d = diffVal(a?.[k], b[k]); if (d !== undefined) { out[k] = d; any = true; } }
  for (const k in a) if (!(k in b)) { (out['-'] ??= []).push(k); any = true; }
  return any ? out : undefined;
}
function diffVal(x, y) {
  if (isObj(y)) return isObj(x) && Array.isArray(x) === Array.isArray(y) ? diff(x, y) : { $: y };
  return x === y ? undefined : y === undefined ? null : y;
}
/** Devuelve un objeto nuevo: a con los cambios d. */
export function patch(a, d) {
  if (d === undefined) return a;
  if (isObj(d) && '$' in d) return d.$;
  const out = Array.isArray(a) ? a.slice() : { ...a };
  for (const k in d) {
    if (k === '-') { for (const g of d[k]) delete out[g]; continue; }
    out[k] = isObj(d[k]) ? patch(out[k], d[k]) : d[k];
  }
  return out;
}
