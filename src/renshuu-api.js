(() => {
  const API_ROOT = "https://api.renshuu.org/v1";
  const inFlight = new Map();

  function dedupe(key, work) {
    if (inFlight.has(key)) return inFlight.get(key);
    const promise = Promise.resolve().then(work).finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  }

  async function request(path, options = {}) {
    const settings = await YRStorage.getSettings();
    if (!settings.apiKey) throw new Error("Add your Renshuu API key in the extension settings first.");
    await YRStorage.recordApiCall();
    const response = await fetch(`${API_ROOT}${path}`, {
      method: options.method || "GET",
      headers: { Authorization: `Bearer ${settings.apiKey}`, Accept: "application/json" }
    });
    if (response.status === 401 || response.status === 403) throw new Error("Renshuu rejected the API key or permission.");
    if (response.status === 429) throw new Error("Renshuu rate-limited this request. Try again later.");
    if (!response.ok && !(options.accept409 && response.status === 409)) {
      throw new Error(`Renshuu request failed (${response.status}).`);
    }
    const text = await response.text();
    return { status: response.status, data: text ? JSON.parse(text) : null };
  }

  function normalizeWord(word) {
    return {
      id: String(word.id),
      written: word.kanji_full || word.hiragana_full || "",
      reading: word.hiragana_full || "",
      meanings: Array.isArray(word.def) ? word.def : [],
      partOfSpeech: word.typeofspeech || "",
      alternateForms: Array.isArray(word.aforms) ? word.aforms : []
    };
  }

  async function discover() {
    return dedupe("discover", async () => {
      const [scheduleResult, listResult] = await Promise.all([request("/schedule"), request("/lists")]);
      const schedules = (scheduleResult.data?.schedules || []).map((item) => ({
        type: "schedule", id: String(item.id), name: item.name || `Schedule ${item.id}`
      }));
      const lists = [];
      for (const termGroup of listResult.data?.termtype_groups || []) {
        if (termGroup.termtype !== "vocab") continue;
        for (const group of termGroup.groups || []) {
          for (const item of group.lists || []) {
            lists.push({ type: "list", id: String(item.list_id), name: item.title || item.name || `List ${item.list_id}` });
          }
        }
      }
      return [...schedules, ...lists];
    });
  }

  async function syncVocabulary(settings) {
    const sourceType = settings.knownSourceType || settings.destinationType;
    const sourceId = settings.knownSourceId || settings.destinationId;
    const key = `sync:${sourceType}:${sourceId}`;
    return dedupe(key, async () => {
      if (!sourceType || !sourceId) throw new Error("Choose a known-vocabulary source first.");
      const entries = new Map();
      let page = 1;
      let totalPages = 1;
      do {
        let path;
        if (sourceType === "my_words") path = `/list/all/vocab?pg=${page}`;
        else if (sourceType === "schedule") path = `/schedule/${encodeURIComponent(sourceId)}/list?group=studied&pg=${page}`;
        else path = `/list/${encodeURIComponent(sourceId)}?pg=${page}`;
        const result = await request(path);
        const contents = result.data?.contents;
        if (!contents || !Array.isArray(contents.terms)) throw new Error("Renshuu returned an unexpected vocabulary-list response.");
        for (const term of contents.terms) {
          if (term?.id && (term.kanji_full || term.hiragana_full)) entries.set(String(term.id), normalizeWord(term));
        }
        totalPages = Math.max(1, Number(contents.total_pg) || 1);
        page += 1;
      } while (page <= totalPages);

      const cache = {
        entries: [...entries.values()],
        lastSync: new Date().toISOString(),
        destinationType: sourceType,
        destinationId: sourceId,
        membershipScope: sourceType === "schedule" ? "studied" : sourceType === "my_words" ? "all-studied-vocabulary" : "all"
      };
      await YRStorage.saveVocabularyCache(cache);
      return cache;
    });
  }

  async function searchWord(value) {
    const query = String(value || "").normalize("NFKC").trim();
    if (!query) return [];
    const cache = await YRStorage.getSearchCache();
    if (cache[query]) return cache[query].words;
    return dedupe(`search:${query}`, async () => {
      const latest = await YRStorage.getSearchCache();
      if (latest[query]) return latest[query].words;
      const result = await request(`/word/search?value=${encodeURIComponent(query)}&pg=1`);
      const words = (result.data?.words || []).map(normalizeWord);
      latest[query] = { words, cachedAt: new Date().toISOString() };
      await YRStorage.saveSearchCache(latest);
      return words;
    });
  }

  async function addWord(word, target = "study") {
    const settings = await YRStorage.getSettings();
    const addType = target === "known"
      ? settings.knownDestinationType
      : (settings.addDestinationType || settings.destinationType);
    const addId = target === "known"
      ? settings.knownDestinationId
      : (settings.addDestinationId || settings.destinationId);
    if (!addType || !addId) throw new Error(`Choose a ${target === "known" ? "Known word" : "To study"} destination in settings first.`);
    const parameter = addType === "schedule" ? "sched_id" : "list_id";
    await dedupe(`add:${word.id}:${addType}:${addId}`, () =>
      request(`/word/${encodeURIComponent(word.id)}?${parameter}=${encodeURIComponent(addId)}`, {
        method: "PUT", accept409: true
      })
    );
    const cache = await YRStorage.getVocabularyCache();
    const sourceType = settings.knownSourceType || settings.destinationType;
    const sourceId = settings.knownSourceId || settings.destinationId;
    // Adding to a schedule creates an unstudied term, so it must not become
    // known locally. Only a writable personal list that is itself the known
    // source can be updated immediately.
    const knownUpdated = target === "known" || (sourceType === "list" && addType === "list" && sourceId === addId);
    if (knownUpdated) {
      const entries = new Map(cache.entries.map((entry) => [String(entry.id), entry]));
      entries.set(String(word.id), word);
      cache.entries = [...entries.values()];
      await YRStorage.saveVocabularyCache(cache);
    }
    return { cache, knownUpdated };
  }

  globalThis.YRRenshuu = { discover, syncVocabulary, searchWord, addWord };
})();
