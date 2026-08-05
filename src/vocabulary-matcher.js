(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YRVocabulary = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function normalize(value) {
    return String(value || "")
      .normalize("NFKC")
      .trim()
      .replace(/[ァ-ヶ]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));
  }

  function createMatcher(entries, ignored = []) {
    const known = new Set();
    for (const entry of entries || []) {
      for (const value of [entry.written, entry.reading, ...(entry.alternateForms || [])]) {
        const key = normalize(value);
        if (key) known.add(key);
      }
    }
    const ignoredKeys = new Set((ignored || []).map(normalize).filter(Boolean));
    return {
      isKnown(token) {
        return [token.base, token.surface, token.reading].map(normalize).some((key) => known.has(key) || ignoredKeys.has(key));
      }
    };
  }

  return { normalize, createMatcher };
});
