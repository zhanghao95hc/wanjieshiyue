interface Preferences { flat: boolean; audio: boolean; music: boolean; fast: boolean; largeText: boolean; mapFocus: boolean; reduced: boolean }
const key = 'worlds-oath.preferences.v1';
export function loadPreferences(): Preferences {
  const defaults = { flat: false, audio: true, music: false, fast: false, largeText: false, mapFocus: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    for (const id of Object.keys(defaults) as (keyof Preferences)[]) {
      if (typeof data?.[id] === 'boolean') defaults[id] = data[id];
    }
  } catch { /* Use local defaults where storage is unavailable. */ }
  return defaults;
}
export function savePreferences(prefs: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(prefs)); } catch { /* Settings remain active for this session. */ }
}
