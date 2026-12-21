/** A boolean setting kept across reloads; nothing stored, or storage that is blocked or full, reads as `fallback`. */
export function readFlag(key: string, fallback = false): boolean {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

export function writeFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // The setting then lasts only until the page closes.
  }
}
