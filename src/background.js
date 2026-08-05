importScripts("storage.js", "renshuu-api.js", "jisho-api.js");

const CAPTION_HOSTS = new Set(["www.youtube.com", "youtube.com"]);

function isAllowedCaptionUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (CAPTION_HOSTS.has(url.hostname) || url.hostname.endsWith(".googlevideo.com"));
  } catch (_) {
    return false;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "captions.fetch") return false;

  if (!isAllowedCaptionUrl(message.url)) {
    sendResponse({ ok: false, error: "Rejected an unexpected caption URL." });
    return false;
  }

  (async () => {
    try {
      const url = new URL(message.url);
      url.searchParams.set("fmt", "json3");
      // YouTube sometimes returns an empty 200 response for caption URLs when
      // the request lacks the same credentials as the signed player request.
      // Try those first, then retry anonymously for public tracks.
      let result = await fetchCaption(url, "include");
      if (!result.ok || !isUsableJson(result.body)) result = await fetchCaption(url, "omit");

      if (!result.ok) throw new Error(`Caption request failed (${result.status}).`);
      if (!isUsableJson(result.body)) {
        throw new Error("YouTube returned an empty or incomplete caption track. Try another Japanese track or reload the video.");
      }
      sendResponse({ ok: true, body: result.body });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  })();

  return true;
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "jisho.lookup") return false;
  YRJisho.lookup(message.value)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  return true;
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message?.type?.startsWith("renshuu.")) return false;

  (async () => {
    try {
      let data;
      if (message.type === "renshuu.state") {
        const settings = await YRStorage.getSettings();
        let cache = await YRStorage.getVocabularyCache();
        const sourceType = settings.knownSourceType || settings.destinationType;
        const sourceId = settings.knownSourceId || settings.destinationId;
        const requiredScope = sourceType === "schedule" ? "studied" : sourceType === "my_words" ? "all-studied-vocabulary" : "all";
        const destinationMatches = cache.destinationType === sourceType && cache.destinationId === sourceId && cache.membershipScope === requiredScope;
        const stale = !cache.lastSync || Date.now() - Date.parse(cache.lastSync) >= 24 * 60 * 60 * 1000;
        if (settings.apiKey && sourceId && (!destinationMatches || stale)) {
          cache = await YRRenshuu.syncVocabulary(settings);
        }
        data = { settings: safeSettings(settings), cache, localKnown: await YRStorage.getLocalKnownWords(), usage: await YRStorage.getUsage() };
      } else if (message.type === "renshuu.saveSettings") {
        const previous = await YRStorage.getSettings();
        const requested = { ...previous, ...(message.settings || {}) };
        if (!message.settings?.apiKey && previous.apiKey) requested.apiKey = previous.apiKey;
        const settings = await YRStorage.saveSettings(requested);
        if (previous.knownSourceType !== settings.knownSourceType || previous.knownSourceId !== settings.knownSourceId) {
          await YRStorage.clearVocabularyCache();
        }
        data = { settings: safeSettings(settings) };
      } else if (message.type === "renshuu.discover") {
        data = { destinations: await YRRenshuu.discover(), usage: await YRStorage.getUsage() };
      } else if (message.type === "renshuu.sync") {
        data = { cache: await YRRenshuu.syncVocabulary(await YRStorage.getSettings()), usage: await YRStorage.getUsage() };
      } else if (message.type === "renshuu.lookup") {
        data = { words: await YRRenshuu.searchWord(message.value), usage: await YRStorage.getUsage() };
      } else if (message.type === "renshuu.add") {
        data = { ...(await YRRenshuu.addWord(message.word, message.target)), usage: await YRStorage.getUsage() };
        if (message.target === "known") data.localKnown = await YRStorage.addLocalKnownWord(message.word);
      } else if (message.type === "renshuu.clearCache") {
        await YRStorage.clearVocabularyCache();
        data = { cleared: true };
      } else {
        throw new Error("Unknown extension request.");
      }
      sendResponse({ ok: true, ...data });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  })();
  return true;
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

function safeSettings(settings) {
  return { ...settings, apiKey: settings.apiKey ? "configured" : "" };
}

async function fetchCaption(url, credentials) {
  const response = await fetch(url, {
    credentials,
    cache: "no-store",
    headers: { Accept: "application/json, text/plain, */*" }
  });
  return { ok: response.ok, status: response.status, body: response.ok ? await response.text() : "" };
}

function isUsableJson(text) {
  if (!text || !text.trim()) return false;
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed.events);
  } catch (_) {
    return false;
  }
}
