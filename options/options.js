(() => {
  const elements = Object.fromEntries([
    "apiKey", "saveKey", "discover", "knownSource", "addDestination", "knownDestination", "sync", "clear",
    "pauseOnClick", "hideOriginal", "ignoreList", "lastSync", "cachedCount", "apiCalls", "status",
    "apiProgress", "apiPercent", "proMode", "resetTimer",
    "knownSearch", "knownSummary", "knownWords", "showVocabularyUnderlines", "extensionEnabled",
    "browserVocabularyInput", "analyzeBrowserVocabulary", "addBrowserKnown", "addBrowserStudy",
    "browserVocabularySummary", "browserVocabularyPreview", "browserKnownCount", "browserStudyCount",
    "sessionEmpty", "sessionDetails", "sessionVideoLink", "sessionDuration", "sessionCaptions",
    "sessionWords", "sessionUniqueWords", "sessionStudy", "sessionKnown"
  ].map((id) => [id, document.getElementById(id)]));
  let settings = {};
  let syncedEntries = [];
  let localKnownEntries = [];
  let localStudyEntries = [];
  let cachedEntries = [];
  let analyzedBrowserVocabulary = [];
  let apiCallCount = 0;
  let activeSession = null;
  let displayedUsageDay = usageDayKey();

  function setStatus(message, error = false) {
    elements.status.textContent = message;
    elements.status.classList.toggle("error", error);
  }

  function busy(button, value) {
    button.disabled = value;
  }

  function formSettings() {
    const [knownSourceType = "", knownSourceId = ""] = elements.knownSource.value.split(":");
    const [addDestinationType = "", addDestinationId = ""] = elements.addDestination.value.split(":");
    const [knownDestinationType = "", knownDestinationId = ""] = elements.knownDestination.value.split(":");
    return {
      ...settings,
      enabled: elements.extensionEnabled.checked,
      apiKey: elements.apiKey.value.trim(),
      knownSourceType,
      knownSourceId,
      knownSourceName: elements.knownSource.selectedOptions[0]?.textContent || "",
      addDestinationType,
      addDestinationId,
      addDestinationName: elements.addDestination.selectedOptions[0]?.textContent || "",
      knownDestinationType,
      knownDestinationId,
      knownDestinationName: elements.knownDestination.selectedOptions[0]?.textContent || "",
      proMode: elements.proMode.checked,
      pauseOnClick: elements.pauseOnClick.checked,
      hideOriginalCaptions: elements.hideOriginal.checked,
      showVocabularyUnderlines: elements.showVocabularyUnderlines.checked,
      ignoreList: elements.ignoreList.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)
    };
  }

  async function save() {
    const response = await chrome.runtime.sendMessage({ type: "renshuu.saveSettings", settings: formSettings() });
    if (!response?.ok) throw new Error(response?.error || "Could not save settings.");
    settings = response.settings;
    elements.apiKey.value = "";
    elements.apiKey.placeholder = settings.apiKey ? "API key configured — leave blank to keep it" : "Paste your Renshuu API key";
    renderApiUsage(apiCallCount);
    setStatus("Settings saved. Reload the YouTube tab to apply caption-behavior changes.");
  }

  function renderState(response) {
    settings = response.settings || {};
    elements.extensionEnabled.checked = settings.enabled !== false;
    elements.knownSource.replaceChildren(new Option("Load your schedules and lists", ""));
    elements.addDestination.replaceChildren(new Option("Load your schedules and lists", ""));
    elements.knownDestination.replaceChildren(new Option("Load your schedules and lists", ""));
    addCurrentSelection(elements.knownSource, settings.knownSourceType, settings.knownSourceId, settings.knownSourceName);
    addCurrentSelection(elements.addDestination, settings.addDestinationType, settings.addDestinationId, settings.addDestinationName);
    addCurrentSelection(elements.knownDestination, settings.knownDestinationType, settings.knownDestinationId, settings.knownDestinationName);
    elements.pauseOnClick.checked = settings.pauseOnClick !== false;
    elements.hideOriginal.checked = Boolean(settings.hideOriginalCaptions);
    elements.showVocabularyUnderlines.checked = settings.showVocabularyUnderlines !== false;
    elements.proMode.checked = Boolean(settings.proMode);
    elements.ignoreList.value = (settings.ignoreList || []).join("\n");
    elements.apiKey.placeholder = settings.apiKey ? "API key configured — leave blank to keep it" : "Paste your Renshuu API key";
    elements.lastSync.textContent = response.cache?.lastSync ? new Date(response.cache.lastSync).toLocaleString() : "Never";
    renderApiUsage(response.usage?.count || 0);
    syncedEntries = response.cache?.entries || [];
    localKnownEntries = response.localKnown || [];
    localStudyEntries = response.localStudy || [];
    cachedEntries = mergeKnownEntries(syncedEntries, localKnownEntries);
    elements.cachedCount.textContent = cachedEntries.length.toLocaleString();
    renderKnownWords();
    renderBrowserVocabularyCounts();
  }

  function renderApiUsage(count) {
    apiCallCount = Number(count) || 0;
    const limit = elements.proMode.checked ? 2000 : 500;
    const percentage = Math.min(100, (apiCallCount / limit) * 100);
    elements.apiProgress.max = limit;
    elements.apiProgress.value = Math.min(apiCallCount, limit);
    elements.apiCalls.textContent = `${apiCallCount.toLocaleString()} / ${limit.toLocaleString()}`;
    elements.apiPercent.textContent = `${percentage < 10 && percentage > 0 ? percentage.toFixed(1) : Math.round(percentage)}%`;
  }

  function formatDuration(seconds) {
    const whole = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(whole / 3600);
    const minutes = Math.floor((whole % 3600) / 60);
    const remainder = whole % 60;
    return hours
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
      : `${minutes}:${String(remainder).padStart(2, "0")}`;
  }

  function renderCurrentSession() {
    const hasSession = Boolean(activeSession?.videoId);
    elements.sessionEmpty.hidden = hasSession;
    elements.sessionDetails.hidden = !hasSession;
    if (!hasSession) return;
    elements.sessionVideoLink.textContent = activeSession.title || `YouTube video ${activeSession.videoId}`;
    elements.sessionVideoLink.href = `https://www.youtube.com/watch?v=${encodeURIComponent(activeSession.videoId)}`;
    const startedAt = Date.parse(activeSession.startedAt || "");
    const elapsed = Number.isFinite(startedAt)
      ? Math.max(Number(activeSession.durationSeconds) || 0, Math.round((Date.now() - startedAt) / 1000))
      : Number(activeSession.durationSeconds) || 0;
    elements.sessionDuration.textContent = formatDuration(elapsed);
    elements.sessionCaptions.textContent = Number(activeSession.captionsViewed || 0).toLocaleString();
    elements.sessionWords.textContent = Number(activeSession.wordClicks || 0).toLocaleString();
    elements.sessionUniqueWords.textContent = Number(activeSession.uniqueWords || 0).toLocaleString();
    elements.sessionStudy.textContent = Number(activeSession.addedToStudy || 0).toLocaleString();
    elements.sessionKnown.textContent = Number(activeSession.markedKnown || 0).toLocaleString();
  }

  async function loadSessionState() {
    const response = await chrome.runtime.sendMessage({ type: "session.state" });
    if (!response?.ok) return;
    activeSession = response.activeSession || null;
    renderCurrentSession();
  }

  function usageDayKey(value = Date.now()) {
    return new Date(value - 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  function nextReset(value = Date.now()) {
    const shifted = new Date(value - 8 * 60 * 60 * 1000);
    return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + 1) + 8 * 60 * 60 * 1000;
  }

  function updateResetTimer() {
    const now = Date.now();
    const currentDay = usageDayKey(now);
    if (currentDay !== displayedUsageDay) {
      displayedUsageDay = currentDay;
      renderApiUsage(0);
    }
    let remaining = Math.max(0, Math.ceil((nextReset(now) - now) / 1000));
    const hours = Math.floor(remaining / 3600);
    remaining %= 3600;
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    elements.resetTimer.textContent = `Renshuu counter resets in ${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s at GMT−8 midnight.`;
  }

  function mergeKnownEntries(synced, local) {
    const entries = new Map(synced.map((entry) => [String(entry.id), entry]));
    for (const entry of local) entries.set(String(entry.id), entry);
    return [...entries.values()];
  }

  function addCurrentSelection(select, type, id, name) {
    if (!type || !id) return;
    const label = type === "my_words" ? "My Words (all studied vocabulary)" : `${type === "schedule" ? "Schedule" : "List"}: ${name || id}`;
    const current = new Option(label, `${type}:${id}`);
    current.selected = true;
    select.add(current);
  }

  function renderKnownWords() {
    const query = elements.knownSearch.value.normalize("NFKC").trim().toLocaleLowerCase();
    const matches = query
      ? cachedEntries.filter((entry) => [entry.written, entry.reading, ...(entry.meanings || [])]
        .some((value) => String(value || "").normalize("NFKC").toLocaleLowerCase().includes(query)))
      : cachedEntries;
    const visible = matches.slice(0, 250);
    elements.knownWords.replaceChildren();
    for (const entry of visible) {
      const row = document.createElement("div");
      row.className = "known-word";
      const written = document.createElement("div");
      written.className = "known-written";
      written.textContent = entry.written || entry.reading;
      const reading = document.createElement("div");
      reading.className = "known-reading";
      reading.textContent = entry.reading || "";
      const meaning = document.createElement("div");
      meaning.className = "known-meaning";
      meaning.textContent = (entry.meanings || []).slice(0, 3).join("; ");
      row.append(written, reading, meaning);
      elements.knownWords.append(row);
    }
    if (!cachedEntries.length) elements.knownSummary.textContent = "No vocabulary is cached yet.";
    else if (!matches.length) elements.knownSummary.textContent = `No cached words match “${elements.knownSearch.value.trim()}”.`;
    else elements.knownSummary.textContent = `Showing ${visible.length.toLocaleString()} of ${matches.length.toLocaleString()} matching cached words${matches.length > visible.length ? " (refine the search to narrow the list)" : ""}.`;
  }

  function renderBrowserVocabularyCounts() {
    elements.browserKnownCount.textContent = localKnownEntries.length.toLocaleString();
    elements.browserStudyCount.textContent = localStudyEntries.length.toLocaleString();
  }

  function browserVocabularyEntry(token) {
    return {
      written: token.base || token.surface,
      reading: token.reading || "",
      meanings: [],
      partOfSpeech: token.partOfSpeech || "",
      alternateForms: token.surface && token.surface !== token.base ? [token.surface] : [],
      surface: token.surface || ""
    };
  }

  function renderBrowserVocabularyPreview() {
    elements.browserVocabularyPreview.replaceChildren();
    for (const word of analyzedBrowserVocabulary.slice(0, 500)) {
      const item = document.createElement("span");
      item.className = "browser-vocabulary-item";
      item.textContent = `${word.written}${word.reading && word.reading !== word.written ? `【${word.reading}】` : ""}`;
      item.title = word.partOfSpeech || "Vocabulary";
      elements.browserVocabularyPreview.append(item);
    }
    const count = analyzedBrowserVocabulary.length;
    elements.browserVocabularySummary.textContent = count
      ? `${count.toLocaleString()} unique vocabulary ${count === 1 ? "entry" : "entries"} found${count > 500 ? "; showing the first 500" : ""}.`
      : "No Japanese vocabulary was found in that text.";
    elements.addBrowserKnown.disabled = !count;
    elements.addBrowserStudy.disabled = !count;
  }

  async function analyzeBrowserVocabulary() {
    const text = elements.browserVocabularyInput.value.trim();
    if (!text) throw new Error("Paste some Japanese words or text first.");
    const tokens = await YRTokenizer.tokenize(text.slice(0, 100000));
    const unique = new Map();
    for (const token of tokens) {
      if (!token.vocabulary) continue;
      const word = browserVocabularyEntry(token);
      const key = `${word.written.normalize("NFKC")}\u0000${word.reading.normalize("NFKC")}`;
      const existing = unique.get(key);
      if (existing && word.surface && !existing.alternateForms.includes(word.surface) && word.surface !== word.written) {
        existing.alternateForms.push(word.surface);
      } else if (!existing) {
        unique.set(key, word);
      }
    }
    analyzedBrowserVocabulary = [...unique.values()].slice(0, 5000);
    renderBrowserVocabularyPreview();
  }

  async function addAnalyzedBrowserVocabulary(target, button) {
    if (!analyzedBrowserVocabulary.length) return;
    busy(button, true);
    try {
      const response = await chrome.runtime.sendMessage({
        type: "vocabulary.localAdd",
        target,
        words: analyzedBrowserVocabulary
      });
      if (!response?.ok) throw new Error(response?.error || "Could not save vocabulary.");
      localKnownEntries = response.localKnown || [];
      localStudyEntries = response.localStudy || [];
      syncedEntries = response.cache?.entries || syncedEntries;
      cachedEntries = mergeKnownEntries(syncedEntries, localKnownEntries);
      elements.cachedCount.textContent = cachedEntries.length.toLocaleString();
      renderKnownWords();
      renderBrowserVocabularyCounts();
      setStatus(`${response.added.toLocaleString()} parsed vocabulary entries added to ${target === "known" ? "Known" : "To study"}. Refresh open YouTube tabs to apply them.`);
    } catch (error) {
      setStatus(error.message, true);
    }
    busy(button, false);
  }

  async function loadState() {
    const response = await chrome.runtime.sendMessage({ type: "renshuu.state" });
    if (!response?.ok) throw new Error(response?.error || "Could not load extension state.");
    renderState(response);
  }

  elements.saveKey.addEventListener("click", async () => {
    busy(elements.saveKey, true);
    try { await save(); } catch (error) { setStatus(error.message, true); }
    busy(elements.saveKey, false);
  });

  elements.discover.addEventListener("click", async () => {
    busy(elements.discover, true);
    try {
      await save();
      const response = await chrome.runtime.sendMessage({ type: "renshuu.discover" });
      if (!response?.ok) throw new Error(response?.error || "Could not load destinations.");
      elements.knownSource.replaceChildren(new Option("Choose what should count as known", ""));
      elements.knownSource.add(new Option("My Words: all vocabulary studied in Renshuu", "my_words:vocab"));
      elements.addDestination.replaceChildren(new Option("Choose where new words should be added", ""));
      elements.knownDestination.replaceChildren(new Option("Choose where known words should be added", ""));
      for (const item of response.destinations) {
        const option = new Option(`${item.type === "schedule" ? "Schedule" : "List"}: ${item.name}`, `${item.type}:${item.id}`);
        option.selected = item.type === settings.knownSourceType && item.id === settings.knownSourceId;
        elements.knownSource.add(option);
        const addOption = new Option(option.textContent, option.value);
        addOption.selected = item.type === settings.addDestinationType && item.id === settings.addDestinationId;
        elements.addDestination.add(addOption);
        const knownOption = new Option(option.textContent, option.value);
        knownOption.selected = item.type === settings.knownDestinationType && item.id === settings.knownDestinationId;
        elements.knownDestination.add(knownOption);
      }
      if (settings.knownSourceType === "my_words") elements.knownSource.value = "my_words:vocab";
      renderApiUsage(response.usage?.count || 0);
      setStatus(`${response.destinations.length} writable schedules and lists loaded. My Words is available as a read-only known source.`);
    } catch (error) { setStatus(error.message, true); }
    busy(elements.discover, false);
  });

  elements.sync.addEventListener("click", async () => {
    busy(elements.sync, true);
    try {
      await save();
      const response = await chrome.runtime.sendMessage({ type: "renshuu.sync" });
      if (!response?.ok) throw new Error(response?.error || "Sync failed.");
      elements.lastSync.textContent = new Date(response.cache.lastSync).toLocaleString();
      syncedEntries = response.cache.entries;
      cachedEntries = mergeKnownEntries(syncedEntries, localKnownEntries);
      elements.cachedCount.textContent = cachedEntries.length.toLocaleString();
      renderKnownWords();
      renderApiUsage(response.usage?.count || 0);
      setStatus("Renshuu vocabulary synced successfully. Reload the YouTube tab.");
    } catch (error) { setStatus(error.message, true); }
    busy(elements.sync, false);
  });

  elements.clear.addEventListener("click", async () => {
    if (!confirm("Clear synced vocabulary, locally marked-known words, and cached definitions? Your API key and destination settings will be kept.")) return;
    busy(elements.clear, true);
    const response = await chrome.runtime.sendMessage({ type: "renshuu.clearCache" });
    if (response?.ok) {
      elements.lastSync.textContent = "Never";
      elements.cachedCount.textContent = "0";
      cachedEntries = [];
      syncedEntries = [];
      localKnownEntries = [];
      localStudyEntries = [];
      renderKnownWords();
      renderBrowserVocabularyCounts();
      setStatus("Local vocabulary, known-word and To study markers, and definition caches were cleared.");
    } else setStatus(response?.error || "Could not clear the cache.", true);
    busy(elements.clear, false);
  });

  elements.knownSearch.addEventListener("input", renderKnownWords);
  elements.browserVocabularyInput.addEventListener("input", () => {
    analyzedBrowserVocabulary = [];
    elements.browserVocabularyPreview.replaceChildren();
    elements.browserVocabularySummary.textContent = "Click Find vocabulary to analyze the pasted text.";
    elements.addBrowserKnown.disabled = true;
    elements.addBrowserStudy.disabled = true;
  });
  elements.analyzeBrowserVocabulary.addEventListener("click", async () => {
    busy(elements.analyzeBrowserVocabulary, true);
    try {
      await analyzeBrowserVocabulary();
      setStatus("Vocabulary was parsed locally. Choose Known or To study below the preview.");
    } catch (error) {
      setStatus(error.message, true);
    }
    busy(elements.analyzeBrowserVocabulary, false);
  });
  elements.addBrowserKnown.addEventListener("click", () => addAnalyzedBrowserVocabulary("known", elements.addBrowserKnown));
  elements.addBrowserStudy.addEventListener("click", () => addAnalyzedBrowserVocabulary("study", elements.addBrowserStudy));
  elements.extensionEnabled.addEventListener("change", async () => {
    const enabled = elements.extensionEnabled.checked;
    const response = await chrome.runtime.sendMessage({
      type: "renshuu.saveSettings",
      settings: { enabled }
    });
    if (response?.ok) {
      settings = response.settings;
      setStatus(`Extension ${enabled ? "enabled" : "disabled"}. Refresh open YouTube tabs to apply the change.`);
    } else {
      elements.extensionEnabled.checked = !enabled;
      setStatus(response?.error || "Could not change the extension state.", true);
    }
  });
  elements.showVocabularyUnderlines.addEventListener("change", async () => {
    const enabled = elements.showVocabularyUnderlines.checked;
    const response = await chrome.runtime.sendMessage({
      type: "renshuu.saveSettings",
      settings: { showVocabularyUnderlines: enabled }
    });
    if (response?.ok) {
      settings = response.settings;
      setStatus(`Vocabulary underlines ${enabled ? "enabled" : "hidden"}. Refresh open YouTube tabs to apply the change.`);
    } else {
      elements.showVocabularyUnderlines.checked = !enabled;
      setStatus(response?.error || "Could not change the underline setting.", true);
    }
  });
  elements.proMode.addEventListener("change", async () => {
    renderApiUsage(apiCallCount);
    const response = await chrome.runtime.sendMessage({
      type: "renshuu.saveSettings",
      settings: { proMode: elements.proMode.checked }
    });
    if (response?.ok) {
      settings = response.settings;
      setStatus(`API limit changed to ${elements.proMode.checked ? "2,000 (Pro)" : "500 (standard)"} calls per GMT−8 day.`);
    } else {
      elements.proMode.checked = !elements.proMode.checked;
      renderApiUsage(apiCallCount);
      setStatus(response?.error || "Could not save the API-limit setting.", true);
    }
  });

  updateResetTimer();
  setInterval(updateResetTimer, 1000);
  setInterval(renderCurrentSession, 1000);
  setInterval(() => loadSessionState().catch(() => {}), 3000);

  loadState().catch((error) => setStatus(error.message, true));
  loadSessionState().catch(() => {});
})();
