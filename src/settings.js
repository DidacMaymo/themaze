const KEY = 'maze.settings';
export const DEFAULTS = { name: '', sens: 1, fov: 90, quality: 'medium', master: 0.8, music: 0.5, sfx: 0.9, minimapRotate: true, shake: true, autoSprint: false, invertY: false };
export function loadSettings() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } }
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* modo privado */ } }
