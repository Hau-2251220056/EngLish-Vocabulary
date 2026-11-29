const MAX_ENTRIES = 32;

export function createExplanationCache() {
  const entries = new Map();
  return {
    get(key) { return entries.get(key) ?? null; },
    set(key, value) {
      entries.delete(key);
      entries.set(key, value);
      if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
    },
    clear() { entries.clear(); },
  };
}
