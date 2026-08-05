(() => {
  let overlay;
  let currentVideoId = null;
  let currentTrackUrl = null;
  let cues = [];
  let animationFrame = 0;
  let loadSequence = 0;
  let captionRequestNumber = 0;
  let matcher = YRVocabulary.createMatcher([]);
  let vocabularyCacheReady = false;
  let settings = {};
  let currentCue = null;
  let currentTokens = [];
  let cueRenderSequence = 0;

  function ensureOverlay() {
    if (!overlay || !overlay.host.isConnected) overlay = new YRCaptionOverlay();
    return overlay;
  }

  function videoElement() {
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function renderLoop() {
    const video = videoElement();
    const cue = video ? YRCaptions.activeCue(cues, video.currentTime * 1000) : null;
    if (cue !== currentCue) {
      currentCue = cue;
      renderCue(cue);
    }
    animationFrame = requestAnimationFrame(renderLoop);
  }

  async function renderCue(cue) {
    const sequence = ++cueRenderSequence;
    if (!cue) {
      currentTokens = [];
      ensureOverlay().setCaption("");
      return;
    }
    try {
      const tokens = await YRTokenizer.tokenize(cue.text);
      if (sequence !== cueRenderSequence) return;
      currentTokens = tokens.map((token) => ({ ...token, known: !token.vocabulary || matcher.isKnown(token) }));
      ensureOverlay().setCaptionTokens(currentTokens, vocabularyCacheReady, handleWordClick);
    } catch (error) {
      ensureOverlay().setCaption(cue.text);
      ensureOverlay().setStatus(`Japanese parser failed: ${error.message}`, true);
    }
  }

  function formatTimestamp(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(whole / 60);
    return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
  }

  async function handleWordClick(token) {
    const video = videoElement();
    if (settings.pauseOnClick && video && !video.paused) video.pause();
    const context = {
      caption: currentCue?.text || "",
      timestamp: formatTimestamp(video?.currentTime || (currentCue?.startMs || 0) / 1000)
    };
    ensureOverlay().showWordCard(token, context, { loading: true });
    const jishoUrl = `https://jisho.org/search/${encodeURIComponent(token.base)}`;
    const response = await chrome.runtime.sendMessage({ type: "jisho.lookup", value: token.base });
    if (!response?.ok) {
      ensureOverlay().showWordCard(token, context, {
        error: response?.error || "The Jisho lookup failed.",
        jishoUrl
      });
      return;
    }
    const canAdd = Boolean(
      (settings.addDestinationType && settings.addDestinationId) ||
      (settings.knownDestinationType && settings.knownDestinationId)
    );
    ensureOverlay().showWordCard(token, context, {
      words: response.words,
      jishoUrl: response.url,
      addLabel: "Renshuu",
      onAdd: canAdd ? (word, button) => resolveRenshuuEntry(word, button, token, context, response.url) : null
    });
  }

  async function resolveRenshuuEntry(jishoWord, button, token, context, jishoUrl) {
    button.disabled = true;
    button.textContent = "Finding the matching Renshuu entry…";
    const response = await chrome.runtime.sendMessage({
      type: "renshuu.lookup",
      value: jishoWord.written || token.base
    });
    if (!response?.ok) {
      button.disabled = false;
      button.textContent = response?.error || "Could not resolve this word in Renshuu.";
      return;
    }
    const actions = [];
    if (settings.addDestinationType && settings.addDestinationId) {
      actions.push({ label: "To study", onClick: (word, addButton) => addWord(word, addButton, token, context, "study") });
    }
    if (settings.knownDestinationType && settings.knownDestinationId) {
      actions.push({ label: "Known word", onClick: (word, addButton) => addWord(word, addButton, token, context, "known") });
    }
    ensureOverlay().showWordCard(token, context, {
      words: response.words,
      jishoUrl,
      actions
    });
  }

  async function addWord(word, button, token, context, target) {
    button.disabled = true;
    button.textContent = "Adding…";
    const response = await chrome.runtime.sendMessage({ type: "renshuu.add", word, target });
    if (!response?.ok) {
      button.disabled = false;
      button.textContent = response?.error || "Add failed";
      return;
    }
    if (target === "known" || response.knownUpdated) {
      const combinedKnown = mergeKnownEntries(response.cache.entries, response.localKnown || []);
      matcher = YRVocabulary.createMatcher(combinedKnown, settings.ignoreList);
      vocabularyCacheReady = true;
      await renderCue(currentCue);
    }
    ensureOverlay().showWordCard(token, context, { words: [word] });
    const destination = target === "known"
      ? (settings.knownDestinationName || "the Known word destination")
      : (settings.addDestinationName || "the To study destination");
    ensureOverlay().setStatus(target === "known" || response.knownUpdated
      ? `Added ${word.written} to ${destination} and updated the known-word cache.`
      : `Added ${word.written} to ${destination}. It will remain unknown until it is studied and My Words is synced.`);
  }

  function mergeKnownEntries(synced, local) {
    const entries = new Map((synced || []).map((entry) => [String(entry.id), entry]));
    for (const entry of local || []) entries.set(String(entry.id), entry);
    return [...entries.values()];
  }

  async function loadVocabularyState() {
    ensureOverlay().setStatus("Loading the local Japanese parser and Renshuu cache…");
    const [, response] = await Promise.all([
      YRTokenizer.init(),
      chrome.runtime.sendMessage({ type: "renshuu.state" })
    ]);
    if (!response?.ok) {
      ensureOverlay().setStatus(response?.error || "Could not load Renshuu settings.", true);
      return;
    }
    settings = response.settings || {};
    const cache = response.cache || { entries: [] };
    vocabularyCacheReady = Boolean(cache.lastSync && cache.destinationId === settings.knownSourceId);
    matcher = YRVocabulary.createMatcher(mergeKnownEntries(cache.entries, response.localKnown), settings.ignoreList);
    document.documentElement.classList.toggle("yr-hide-youtube-captions", Boolean(settings.hideOriginalCaptions));
    if (vocabularyCacheReady) {
      ensureOverlay().setStatus(`${cache.entries.length.toLocaleString()} known Renshuu words cached · ${response.usage.count} API calls today.`);
    } else {
      ensureOverlay().setStatus("Open the extension settings, choose a Renshuu list or schedule, and sync it.");
    }
    if (currentCue) renderCue(currentCue);
  }

  function fetchTrackFromPage(trackUrl) {
    return new Promise((resolve) => {
      const requestId = `yr-${Date.now()}-${++captionRequestNumber}`;
      const timeout = setTimeout(() => {
        document.removeEventListener("youtube-renshuu:caption-fetch-result", onResult);
        resolve({ ok: false, error: "The YouTube page did not answer the caption request." });
      }, 12000);

      function onResult(event) {
        if (event.detail?.requestId !== requestId) return;
        clearTimeout(timeout);
        document.removeEventListener("youtube-renshuu:caption-fetch-result", onResult);
        resolve(event.detail);
      }

      document.addEventListener("youtube-renshuu:caption-fetch-result", onResult);
      document.dispatchEvent(new CustomEvent("youtube-renshuu:caption-fetch", {
        detail: { requestId, url: trackUrl }
      }));
    });
  }

  async function downloadTrack(trackUrl) {
    // Fetch in YouTube's MAIN world first. Signed timed-text URLs can return an
    // empty 200 response when requested from a chrome-extension:// origin.
    const pageResponse = await fetchTrackFromPage(trackUrl);
    if (pageResponse?.ok) return pageResponse;

    const workerResponse = await chrome.runtime.sendMessage({ type: "captions.fetch", url: trackUrl });
    if (workerResponse?.ok) return workerResponse;
    return {
      ok: false,
      error: pageResponse?.error || workerResponse?.error || "Could not load captions."
    };
  }

  async function fetchTrack(trackUrl) {
    const sequence = ++loadSequence;
    currentTrackUrl = trackUrl;
    cues = [];
    ensureOverlay().setStatus("Loading Japanese captions…");
    const response = await downloadTrack(trackUrl);
    if (sequence !== loadSequence) return;
    if (!response?.ok) {
      ensureOverlay().setStatus(response?.error || "Could not load captions.", true);
      return;
    }
    try {
      cues = YRCaptions.parseCaptionData(response.body);
      const cacheMessage = vocabularyCacheReady ? "Renshuu matching is active." : "Configure Renshuu settings to mark known words.";
      ensureOverlay().setStatus(`${cues.length.toLocaleString()} caption cues loaded. ${cacheMessage}`);
    } catch (error) {
      ensureOverlay().setStatus(`Could not parse captions: ${error.message}`, true);
    }
  }

  function handlePlayerData(detail) {
    if (!location.pathname.startsWith("/watch")) return;
    const tracks = YRCaptions.japaneseTracks(detail?.tracks);
    const firstTrack = tracks.find((track) => track.kind !== "asr") || tracks[0];
    const videoChanged = detail?.videoId && detail.videoId !== currentVideoId;
    if (videoChanged) {
      currentVideoId = detail.videoId;
      currentTrackUrl = null;
      cues = [];
    }

    const panel = ensureOverlay();
    if (!firstTrack) {
      panel.setTracks([], "", () => {});
      panel.setCaption("");
      panel.setStatus("No Japanese caption track is available for this video.");
      return;
    }

    const selected = tracks.some((track) => track.baseUrl === currentTrackUrl) ? currentTrackUrl : firstTrack.baseUrl;
    panel.setTracks(tracks, selected, fetchTrack);
    if (selected !== currentTrackUrl) fetchTrack(selected);
  }

  document.addEventListener("youtube-renshuu:player-data", (event) => handlePlayerData(event.detail));
  document.addEventListener("yt-navigate-start", () => {
    loadSequence += 1;
    currentVideoId = null;
    currentTrackUrl = null;
    cues = [];
    currentCue = null;
    overlay?.setCaption("");
    overlay?.setStatus("Waiting for the next video…");
  });
  cancelAnimationFrame(animationFrame);
  renderLoop();
  loadVocabularyState().catch((error) => ensureOverlay().setStatus(error.message, true));
})();
