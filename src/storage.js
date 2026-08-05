(() => {
  const SETTINGS_KEY = "renshuuSettings";
  const CACHE_KEY = "vocabularyCache";
  const SEARCH_KEY = "wordSearchCache";
  const JISHO_KEY = "jishoSearchCache";
  const LOCAL_KNOWN_KEY = "localKnownWords";
  const USAGE_KEY = "apiUsage";
  let usageQueue = Promise.resolve();

  const defaults = {
    apiKey: "",
    destinationType: "",
    destinationId: "",
    destinationName: "",
    knownSourceType: "",
    knownSourceId: "",
    knownSourceName: "",
    addDestinationType: "",
    addDestinationId: "",
    addDestinationName: "",
    knownDestinationType: "",
    knownDestinationId: "",
    knownDestinationName: "",
    proMode: false,
    pauseOnClick: true,
    hideOriginalCaptions: false,
    ignoreList: []
  };

  const getLocal = (keys) => chrome.storage.local.get(keys);
  const setLocal = (value) => chrome.storage.local.set(value);

  async function getSettings() {
    const result = await getLocal(SETTINGS_KEY);
    const settings = { ...defaults, ...(result[SETTINGS_KEY] || {}) };
    // Migrate the single destination used by builds before 0.3.0.
    if (!settings.knownSourceType && settings.destinationType) {
      settings.knownSourceType = settings.destinationType;
      settings.knownSourceId = settings.destinationId;
      settings.knownSourceName = settings.destinationName;
    }
    if (!settings.addDestinationType && settings.destinationType) {
      settings.addDestinationType = settings.destinationType;
      settings.addDestinationId = settings.destinationId;
      settings.addDestinationName = settings.destinationName;
    }
    return settings;
  }

  async function saveSettings(settings) {
    const clean = { ...defaults, ...settings };
    clean.apiKey = String(clean.apiKey || "").trim();
    clean.ignoreList = Array.isArray(clean.ignoreList) ? clean.ignoreList : [];
    await setLocal({ [SETTINGS_KEY]: clean });
    return clean;
  }

  async function getVocabularyCache() {
    const result = await getLocal(CACHE_KEY);
    return result[CACHE_KEY] || { entries: [], lastSync: null, destinationType: "", destinationId: "", membershipScope: "" };
  }

  async function saveVocabularyCache(cache) {
    await setLocal({ [CACHE_KEY]: cache });
  }

  async function clearVocabularyCache() {
    await chrome.storage.local.remove([CACHE_KEY, SEARCH_KEY, JISHO_KEY, LOCAL_KNOWN_KEY]);
  }

  async function getSearchCache() {
    const result = await getLocal(SEARCH_KEY);
    return result[SEARCH_KEY] || {};
  }

  async function saveSearchCache(cache) {
    await setLocal({ [SEARCH_KEY]: cache });
  }

  async function getJishoCache() {
    const result = await getLocal(JISHO_KEY);
    return result[JISHO_KEY] || {};
  }

  async function saveJishoCache(cache) {
    await setLocal({ [JISHO_KEY]: cache });
  }

  async function getLocalKnownWords() {
    const result = await getLocal(LOCAL_KNOWN_KEY);
    return result[LOCAL_KNOWN_KEY] || [];
  }

  async function addLocalKnownWord(word) {
    const words = await getLocalKnownWords();
    const byId = new Map(words.map((entry) => [String(entry.id), entry]));
    byId.set(String(word.id), { ...word, localKnown: true, markedKnownAt: new Date().toISOString() });
    const updated = [...byId.values()];
    await setLocal({ [LOCAL_KNOWN_KEY]: updated });
    return updated;
  }

  function usageDayKey(value = Date.now()) {
    // Renshuu's requested quota window is fixed GMT-8, independent of DST.
    return new Date(value - 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  function nextUsageReset(value = Date.now()) {
    const shifted = new Date(value - 8 * 60 * 60 * 1000);
    return Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() + 1
    ) + 8 * 60 * 60 * 1000;
  }

  async function getDailyLimit() {
    return (await getSettings()).proMode ? 2000 : 500;
  }

  async function getUsage() {
    const result = await getLocal(USAGE_KEY);
    const usage = result[USAGE_KEY];
    const date = usageDayKey();
    return usage?.date === date ? usage : { date, count: 0 };
  }

  function recordApiCall() {
    const next = usageQueue.then(async () => {
      const usage = await getUsage();
      const limit = await getDailyLimit();
      if (usage.count >= limit) throw new Error(`The local ${limit.toLocaleString()}-call daily Renshuu limit has been reached.`);
      usage.count += 1;
      await setLocal({ [USAGE_KEY]: usage });
      return usage;
    });
    usageQueue = next.catch(() => {});
    return next;
  }

  globalThis.YRStorage = {
    getSettings,
    saveSettings,
    getVocabularyCache,
    saveVocabularyCache,
    clearVocabularyCache,
    getSearchCache,
    saveSearchCache,
    getJishoCache,
    saveJishoCache,
    getLocalKnownWords,
    addLocalKnownWord,
    getUsage,
    recordApiCall,
    getDailyLimit,
    usageDayKey,
    nextUsageReset
  };
})();
