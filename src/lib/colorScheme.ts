import { useSyncExternalStore } from 'react';

const KEY = 'aurora-color-scheme';
const system = window.matchMedia('(prefers-color-scheme: dark)');
/** `--bg`, for the bar of the phone above an installed app. `index.html` has both for the start. */
const BARS = { light: '#f4f6f6', dark: '#151a1c' };
const listeners = new Set<() => void>();

function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // Blocked storage: follow the system.
  }
}

let chosen = stored();
const isDark = () => (chosen ? chosen === 'dark' : system.matches);

function apply() {
  document.documentElement.classList.toggle('dark', isDark());
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((bar) => {
    bar.content = BARS[isDark() ? 'dark' : 'light'];
  });
  listeners.forEach((listener) => {
    listener();
  });
}

system.addEventListener('change', apply);
apply();

function toggle() {
  chosen = isDark() ? 'light' : 'dark';
  try {
    localStorage.setItem(KEY, chosen);
  } catch {
    // The choice lasts until the page is closed.
  }
  apply();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The system's choice until the user makes one. */
export const useColorScheme = () => ({ dark: useSyncExternalStore(subscribe, isDark), toggle });
