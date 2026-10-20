(() => {
  const SETTINGS_KEY = "renshuuSettings";
  const CACHE_KEY = "vocabularyCache";
  const SEARCH_KEY = "wordSearchCache";
  const JISHO_KEY = "jishoSearchCache";
  const LOCAL_KNOWN_KEY = "localKnownWords";
  const LOCAL_STUDY_KEY = "localStudyWords";
  const VIDEO_DIFFICULTY_KEY = "videoDifficultyCache";
  const VIDEO_SESSIONS_KEY = "videoStudySessions";
  const ACTIVE_VIDEO_SESSION_KEY = "activeVideoStudySession";
  const USAGE_KEY = "apiUsage";
  let usageQueue = Promise.resolve();

  const defaults = {
    enabled: true,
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
    showVocabularyUnderlines: true,
    showFurigana: false,
    toolbarHidden: false,
    captionViewMode: "floating",
    captionPosition: null,
    captionFontScale: 100,
    captionBackgroundOpacity: 82,
    ignoreList: []
  };

  const getLocal = (keys) => chrome.storage.local.get(keys);
  const setLocal = (value) => chrome.storage.local.set(value);
  const removeLocal = (keys) => chrome.storage.local.remove(keys);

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
    // Difficulty is personalized, so a changed known-word list makes old scores stale.
    await chrome.storage.local.remove([VIDEO_DIFFICULTY_KEY]);
  }

  async function clearVocabularyCache() {
    await chrome.storage.local.remove([CACHE_KEY, SEARCH_KEY, JISHO_KEY, LOCAL_KNOWN_KEY, LOCAL_STUDY_KEY, VIDEO_DIFFICULTY_KEY]);
  }

  async function clearSyncedVocabularyCache() {
    await chrome.storage.local.remove([CACHE_KEY, VIDEO_DIFFICULTY_KEY]);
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

  async function addLocalKnownWords(newWords) {
    const words = await getLocalKnownWords();
    const byId = new Map(words.map((entry) => [String(entry.id), entry]));
    const markedKnownAt = new Date().toISOString();
    for (const word of newWords || []) {
      if (!word?.id || !word?.written) continue;
      byId.set(String(word.id), { ...word, localKnown: true, localStudy: false, markedKnownAt });
    }
    const updated = [...byId.values()];
    await setLocal({ [LOCAL_KNOWN_KEY]: updated });
    const addedIds = new Set((newWords || []).map((word) => String(word?.id || "")).filter(Boolean));
    const studyWords = await getLocalStudyWords();
    await setLocal({ [LOCAL_STUDY_KEY]: studyWords.filter((entry) => !addedIds.has(String(entry.id))) });
    await chrome.storage.local.remove([VIDEO_DIFFICULTY_KEY]);
    return updated;
  }

  async function addLocalKnownWord(word) {
    return addLocalKnownWords([word]);
  }

  async function getLocalStudyWords() {
    const result = await getLocal(LOCAL_STUDY_KEY);
    return result[LOCAL_STUDY_KEY] || [];
  }

  async function addLocalStudyWords(newWords) {
    const words = await getLocalStudyWords();
    const byId = new Map(words.map((entry) => [String(entry.id), entry]));
    const addedToStudyAt = new Date().toISOString();
    for (const word of newWords || []) {
      if (!word?.id || !word?.written) continue;
      byId.set(String(word.id), { ...word, localStudy: true, addedToStudyAt });
    }
    const updated = [...byId.values()];
    await setLocal({ [LOCAL_STUDY_KEY]: updated });
    const addedIds = new Set((newWords || []).map((word) => String(word?.id || "")).filter(Boolean));
    const knownWords = await getLocalKnownWords();
    const remainingKnown = knownWords.filter((entry) => !addedIds.has(String(entry.id)));
    if (remainingKnown.length !== knownWords.length) {
      await setLocal({ [LOCAL_KNOWN_KEY]: remainingKnown });
      await chrome.storage.local.remove([VIDEO_DIFFICULTY_KEY]);
    }
    return updated;
  }

  async function addLocalStudyWord(word) {
    return addLocalStudyWords([word]);
  }

  async function removeLocalStudyWord(wordId) {
    const words = await getLocalStudyWords();
    const updated = words.filter((entry) => String(entry.id) !== String(wordId));
    await setLocal({ [LOCAL_STUDY_KEY]: updated });
    return updated;
  }

  async function getVideoDifficultyCache() {
    const result = await getLocal(VIDEO_DIFFICULTY_KEY);
    return result[VIDEO_DIFFICULTY_KEY] || {};
  }

  async function saveVideoDifficulty(videoId, difficulty) {
    const cache = await getVideoDifficultyCache();
    cache[String(videoId)] = { ...difficulty, scannedAt: new Date().toISOString() };
    await setLocal({ [VIDEO_DIFFICULTY_KEY]: cache });
    return cache[String(videoId)];
  }

  async function getVideoStudySessions() {
    const result = await getLocal(VIDEO_SESSIONS_KEY);
    return result[VIDEO_SESSIONS_KEY] || {};
  }

  async function saveVideoStudySession(summary) {
    if (!summary?.videoId) return null;
    const sessions = await getVideoStudySessions();
    const videoSessions = Array.isArray(sessions[summary.videoId]) ? sessions[summary.videoId] : [];
    videoSessions.unshift({ ...summary, savedAt: new Date().toISOString() });
    sessions[summary.videoId] = videoSessions.slice(0, 20);
    await setLocal({ [VIDEO_SESSIONS_KEY]: sessions });
    return sessions[summary.videoId][0];
  }

  async function getActiveVideoStudySession() {
    const result = await getLocal(ACTIVE_VIDEO_SESSION_KEY);
    return result[ACTIVE_VIDEO_SESSION_KEY] || null;
  }

  async function saveActiveVideoStudySession(summary) {
    if (!summary?.videoId) return null;
    const activeSession = { ...summary, updatedAt: new Date().toISOString() };
    await setLocal({ [ACTIVE_VIDEO_SESSION_KEY]: activeSession });
    return activeSession;
  }

  async function clearActiveVideoStudySession(videoId) {
    const activeSession = await getActiveVideoStudySession();
    if (videoId && activeSession?.videoId && String(activeSession.videoId) !== String(videoId)) return activeSession;
    await removeLocal([ACTIVE_VIDEO_SESSION_KEY]);
    return null;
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
    clearSyncedVocabularyCache,
    getSearchCache,
    saveSearchCache,
    getJishoCache,
    saveJishoCache,
    getLocalKnownWords,
    addLocalKnownWord,
    addLocalKnownWords,
    getLocalStudyWords,
    addLocalStudyWord,
    addLocalStudyWords,
    removeLocalStudyWord,
    getVideoDifficultyCache,
    saveVideoDifficulty,
    getVideoStudySessions,
    saveVideoStudySession,
    getActiveVideoStudySession,
    saveActiveVideoStudySession,
    clearActiveVideoStudySession,
    getUsage,
    recordApiCall,
    getDailyLimit,
    usageDayKey,
    nextUsageReset
  };
})();
