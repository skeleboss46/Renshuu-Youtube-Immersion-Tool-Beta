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
  if (message?.type !== "vocabulary.localAdd") return false;

  (async () => {
    try {
      const target = message.target === "known" ? "known" : message.target === "study" ? "study" : "";
      if (!target) throw new Error("Choose either the browser Known or To study cache.");
      const words = (Array.isArray(message.words) ? message.words : [message.word])
        .slice(0, 5000)
        .map(normalizeBrowserWord)
        .filter(Boolean);
      if (!words.length) throw new Error("No valid Japanese vocabulary was provided.");
      if (target === "known") await YRStorage.addLocalKnownWords(words);
      else await YRStorage.addLocalStudyWords(words);
      sendResponse({
        ok: true,
        added: words.length,
        localKnown: await YRStorage.getLocalKnownWords(),
        localStudy: await YRStorage.getLocalStudyWords(),
        cache: await YRStorage.getVocabularyCache()
      });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  })();
  return true;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.type?.startsWith("scan.") && !message?.type?.startsWith("session.")) return false;

  (async () => {
    try {
      if (message.type === "scan.state") {
        sendResponse({ ok: true, cache: await YRStorage.getVideoDifficultyCache() });
        return;
      }
      if (message.type === "scan.start") {
        const videoId = youtubeVideoId(message.url);
        if (!videoId) throw new Error("This thumbnail did not contain a valid YouTube video URL.");
        const url = new URL(message.url, "https://www.youtube.com/");
        url.searchParams.set("yr_scan", `${Date.now()}-${Math.random().toString(36).slice(2)}`);
        url.searchParams.set("yr_origin", String(sender.tab?.id || ""));
        const tab = await chrome.tabs.create({ url: url.href, active: false });
        sendResponse({ ok: true, videoId, tabId: tab.id });
        return;
      }
      if (message.type === "scan.complete") {
        const originTabId = Number(message.originTabId);
        let result = null;
        if (message.result && message.videoId) {
          result = await YRStorage.saveVideoDifficulty(message.videoId, message.result);
        }
        if (Number.isInteger(originTabId) && originTabId > 0) {
          chrome.tabs.sendMessage(originTabId, {
            type: "scan.result",
            videoId: message.videoId,
            result,
            error: message.error || ""
          }).catch(() => {});
        }
        if (sender.tab?.id) chrome.tabs.remove(sender.tab.id).catch(() => {});
        sendResponse({ ok: true });
        return;
      }
      if (message.type === "session.state") {
        let activeSession = await YRStorage.getActiveVideoStudySession();
        const lastUpdate = Date.parse(activeSession?.updatedAt || "");
        if (activeSession && (!Number.isFinite(lastUpdate) || Date.now() - lastUpdate > 45_000)) {
          await YRStorage.clearActiveVideoStudySession(activeSession.videoId);
          activeSession = null;
        }
        sendResponse({ ok: true, activeSession });
        return;
      }
      if (message.type === "session.update") {
        sendResponse({ ok: true, activeSession: await YRStorage.saveActiveVideoStudySession(message.summary) });
        return;
      }
      if (message.type === "session.save") {
        const session = await YRStorage.saveVideoStudySession(message.summary);
        await YRStorage.clearActiveVideoStudySession(message.summary?.videoId);
        sendResponse({ ok: true, session });
        return;
      }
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
        data = {
          settings: safeSettings(settings),
          cache,
          localKnown: await YRStorage.getLocalKnownWords(),
          localStudy: await YRStorage.getLocalStudyWords(),
          usage: await YRStorage.getUsage()
        };
      } else if (message.type === "renshuu.saveSettings") {
        const previous = await YRStorage.getSettings();
        const requested = { ...previous, ...(message.settings || {}) };
        if (!message.settings?.apiKey && previous.apiKey) requested.apiKey = previous.apiKey;
        const settings = await YRStorage.saveSettings(requested);
        if (previous.knownSourceType !== settings.knownSourceType || previous.knownSourceId !== settings.knownSourceId) {
          await YRStorage.clearSyncedVocabularyCache();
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
        if (message.target === "known") {
          await YRStorage.addLocalKnownWord(message.word);
        } else {
          await YRStorage.addLocalStudyWord(message.word);
        }
        data.localKnown = await YRStorage.getLocalKnownWords();
        data.localStudy = await YRStorage.getLocalStudyWords();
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

function normalizeBrowserWord(word) {
  const written = String(word?.written || word?.base || "").normalize("NFKC").trim().slice(0, 200);
  const reading = String(word?.reading || "").normalize("NFKC").trim().slice(0, 200);
  if (!written || !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(written)) return null;
  const alternateForms = [...new Set((word?.alternateForms || [word?.surface])
    .map((value) => String(value || "").normalize("NFKC").trim())
    .filter(Boolean).map((value) => value.slice(0, 200)).slice(0, 20))];
  const meanings = (word?.meanings || []).map((value) => String(value || "").trim()).filter(Boolean).slice(0, 20);
  return {
    id: `browser:${encodeURIComponent(written)}:${encodeURIComponent(reading)}`,
    written,
    reading,
    meanings,
    partOfSpeech: String(word?.partOfSpeech || "").slice(0, 200),
    alternateForms,
    source: "browser"
  };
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

function youtubeVideoId(value) {
  try {
    const url = new URL(value, "https://www.youtube.com/");
    if (url.hostname !== "www.youtube.com" && url.hostname !== "youtube.com") return null;
    return url.searchParams.get("v") || url.pathname.match(/^\/shorts\/([^/?]+)/)?.[1] || null;
  } catch (_) {
    return null;
  }
}
