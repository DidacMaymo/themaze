const KEY = 'maze.settings';
export const DEFAULTS = { name: '', game: 'maze', sens: 1, fov: 90, quality: 'medium', master: 0.8, music: 0.5, sfx: 0.9, minimapRotate: true, shake: true, autoSprint: true, invertY: false, v: 2 };
// v2: correr es lo normal, también para quien ya jugaba con la versión anterior
export function loadSettings() { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (!(s.v >= 2)) delete s.autoSprint; return { ...DEFAULTS, ...s, v: 2 }; } catch { return { ...DEFAULTS }; } }
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* modo privado */ } }
