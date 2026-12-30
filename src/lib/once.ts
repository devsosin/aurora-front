/** True the first time only. Not when it cannot be kept: it would be said each time. */
export function isFirst(key: string) {
  try {
    if (localStorage.getItem(key) !== null) return false;
    localStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}
