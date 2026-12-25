import { useSyncExternalStore } from 'react';

const KEY = 'aurora-color-scheme';
const system = window.matchMedia('(prefers-color-scheme: dark)');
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
