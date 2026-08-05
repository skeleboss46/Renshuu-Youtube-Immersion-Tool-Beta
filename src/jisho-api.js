(() => {
  const API_ROOT = "https://jisho.org/api/v1/search/words";
  const inFlight = new Map();

  function jishoUrl(query) {
    return `https://jisho.org/search/${encodeURIComponent(query)}`;
  }

  function normalizeEntry(entry, query) {
    const japanese = entry.japanese || [];
    const exact = japanese.find((form) => form.word === query || form.reading === query) || japanese[0] || {};
    const meanings = [];
    const parts = new Set();
    for (const sense of entry.senses || []) {
      for (const meaning of sense.english_definitions || []) {
        if (!meanings.includes(meaning)) meanings.push(meaning);
      }
      for (const part of sense.parts_of_speech || []) parts.add(part);
    }
    return {
      id: entry.slug || `${exact.word || exact.reading || query}:${exact.reading || ""}`,
      written: exact.word || exact.reading || entry.slug || query,
      reading: exact.reading || "",
      meanings,
      partOfSpeech: [...parts].join(", "),
      alternateForms: japanese.flatMap((form) => [form.word, form.reading]).filter(Boolean),
      jishoUrl: jishoUrl(entry.slug || query),
      source: "jisho"
    };
  }

  async function lookup(value) {
    const query = String(value || "").normalize("NFKC").trim();
    if (!query) return { words: [], url: jishoUrl("") };
    const cache = await YRStorage.getJishoCache();
    if (cache[query]) return cache[query];
    if (inFlight.has(query)) return inFlight.get(query);

    const promise = (async () => {
      const response = await fetch(`${API_ROOT}?keyword=${encodeURIComponent(query)}`, {
        headers: { Accept: "application/json" }, cache: "no-store"
      });
      if (!response.ok) throw new Error(`Jisho lookup failed (${response.status}).`);
      const payload = await response.json();
      const result = {
        words: (payload.data || []).slice(0, 8).map((entry) => normalizeEntry(entry, query)),
        url: jishoUrl(query),
        cachedAt: new Date().toISOString()
      };
      const latest = await YRStorage.getJishoCache();
      latest[query] = result;
      await YRStorage.saveJishoCache(latest);
      return result;
    })().finally(() => inFlight.delete(query));
    inFlight.set(query, promise);
    return promise;
  }

  globalThis.YRJisho = { lookup, normalizeEntry, jishoUrl };
})();
