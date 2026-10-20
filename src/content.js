(() => {
  let overlay;
  let currentVideoId = null;
  let currentTrackUrl = null;
  let cues = [];
  let animationFrame = 0;
  let loadSequence = 0;
  let captionRequestNumber = 0;
  let matcher = YRVocabulary.createMatcher([]);
  let studyMatcher = YRVocabulary.createMatcher([]);
  let vocabularyCacheReady = false;
  let settings = {};
  let currentCue = null;
  let currentTokens = [];
  let cueRenderSequence = 0;
  let wordLookupSequence = 0;
  let statsSequence = 0;
  let timelineRenderSequence = 0;
  let captionTimeline = [];
  let sideLayoutFrame = 0;
  let readerMode = false;
  let readerReturnViewMode = null;
  let studySession = null;
  let scanCache = {};
  let scanDecorationTimer = 0;
  let titleDecorationSequence = 0;
  let vocabularyDisplayRevision = 0;
  let scanFinished = false;
  const pageParameters = new URL(location.href).searchParams;
  const scanMode = pageParameters.has("yr_scan");
  const scanOriginTabId = pageParameters.get("yr_origin") || "";
  let scanTimeout = 0;

  async function sendRuntimeMessage(message) {
    try {
      if (!chrome.runtime?.id) throw new Error("Extension context invalidated.");
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      const contextLost = /extension context invalidated|message port closed|receiving end does not exist/i.test(detail);
      return {
        ok: false,
        error: contextLost
          ? "The extension was reloaded. Refresh this YouTube tab to reconnect it."
          : detail
      };
    }
  }

  function ensureOverlay() {
    if (!overlay || !overlay.host.isConnected) {
      overlay = new YRCaptionOverlay();
      overlay.setFurigana(Boolean(settings.showFurigana), handleFuriganaToggle);
      overlay.setAppearance(settings.captionFontScale, settings.captionBackgroundOpacity, handleAppearanceChange);
      overlay.setToolbarHidden(Boolean(settings.toolbarHidden), handleToolbarToggle);
      overlay.setDragHandler(handleOverlayPosition);
      overlay.setViewMode(settings.captionViewMode, handleViewModeToggle);
      overlay.setReaderMode(false, handleReaderToggle);
      overlay.setPosition(settings.captionPosition);
      overlay.setPanelHandlers(handleViewModeToggle, handleReaderToggle);
      overlay.setCaptionTimeline(captionTimeline, handleTimelineSeek, Boolean(settings.showFurigana), handleTimelineWordClick, vocabularyCacheReady);
    }
    return overlay;
  }

  function videoElement() {
    const activeShort = document.querySelector(
      "ytd-reel-video-renderer[is-active] video, ytd-reel-video-renderer[active] video"
    );
    if (activeShort) return activeShort;
    const videos = [...document.querySelectorAll("video.html5-main-video, video")];
    const playing = videos.find((video) => !video.paused && !video.ended);
    if (playing) return playing;
    return videos
      .map((video) => {
        const rect = video.getBoundingClientRect();
        const width = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
        const height = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
        return { video, visibleArea: width * height };
      })
      .sort((a, b) => b.visibleArea - a.visibleArea)[0]?.video || null;
  }

  function isVideoPage() {
    return location.pathname.startsWith("/watch") || location.pathname.startsWith("/shorts/");
  }

  function pageVideoId() {
    return location.pathname.startsWith("/shorts/")
      ? location.pathname.match(/^\/shorts\/([^/?]+)/)?.[1] || null
      : new URL(location.href).searchParams.get("v");
  }

  function renderLoop() {
    const video = videoElement();
    if (overlay && settings.captionViewMode === "side" && sideLayoutFrame++ % 30 === 0) {
      overlay.setSideAnchor(video);
    }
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
      ensureOverlay().setTimelineCurrent(null);
      return;
    }
    recordCaption(cue);
    try {
      const visibleText = cue.displayText || cue.text;
      const tokens = await YRTokenizer.tokenize(visibleText);
      if (sequence !== cueRenderSequence) return;
      currentTokens = tokens.map((token) => ({
        ...token,
        known: !token.vocabulary || matcher.isKnown(token),
        studying: token.vocabulary && studyMatcher.isKnown(token)
      }));
      ensureOverlay().setCaptionTokens(currentTokens, vocabularyCacheReady, handleWordClick, Boolean(settings.showFurigana));
    } catch (error) {
      ensureOverlay().setCaption(cue.displayText || cue.text);
      ensureOverlay().setStatus(`Japanese parser failed: ${error.message}`, true);
    }
  }

  async function updateKnownPercentage() {
    const sequence = ++statsSequence;
    if (!vocabularyCacheReady || !cues.length) {
      ensureOverlay().setKnownPercentage(null, "hidden");
      return;
    }
    ensureOverlay().setKnownPercentage(null, "loading");
    try {
      const stats = await YRCaptionStats.calculate(
        cues,
        (text) => YRTokenizer.tokenize(text),
        matcher,
        () => sequence === statsSequence
      );
      if (stats && sequence === statsSequence) {
        ensureOverlay().setKnownPercentage(stats);
        if (scanMode) completeScan({
          ...stats,
          label: difficultyLabel(stats.percent),
          title: document.title.replace(/\s*-\s*YouTube\s*$/, "")
        });
      }
    } catch (_) {
      if (sequence === statsSequence) ensureOverlay().setKnownPercentage(null, "hidden");
    }
  }

  async function handleFuriganaToggle(enabled) {
    settings = { ...settings, showFurigana: Boolean(enabled) };
    ensureOverlay().setFurigana(settings.showFurigana, handleFuriganaToggle);
    await renderCue(currentCue);
    refreshCaptionTimeline();
    const response = await sendRuntimeMessage({
      type: "renshuu.saveSettings",
      settings: { showFurigana: settings.showFurigana }
    });
    if (!response?.ok) ensureOverlay().setStatus(response?.error || "Could not save the furigana setting.", true);
  }

  async function saveOverlaySetting(update) {
    settings = { ...settings, ...update };
    const response = await sendRuntimeMessage({ type: "renshuu.saveSettings", settings: update });
    if (!response?.ok) ensureOverlay().setStatus(response?.error || "Could not save the caption layout setting.", true);
  }

  function handleToolbarToggle(hidden) {
    ensureOverlay().setToolbarHidden(Boolean(hidden), handleToolbarToggle);
    saveOverlaySetting({ toolbarHidden: Boolean(hidden) });
  }

  function handleOverlayPosition(position) {
    saveOverlaySetting({ captionPosition: position });
  }

  function handleAppearanceChange(fontScale, backgroundOpacity) {
    saveOverlaySetting({ captionFontScale: fontScale, captionBackgroundOpacity: backgroundOpacity });
  }

  async function handleViewModeToggle(mode) {
    const captionViewMode = mode === "side" ? "side" : "floating";
    if (captionViewMode === "floating" && readerMode) await handleReaderToggle(false);
    settings = { ...settings, captionViewMode };
    ensureOverlay().setViewMode(captionViewMode, handleViewModeToggle);
    ensureOverlay().setReaderMode(false, handleReaderToggle);
    ensureOverlay().setSideAnchor(videoElement());
    saveOverlaySetting({ captionViewMode });
  }

  async function handleReaderToggle(enabled) {
    const panel = ensureOverlay();
    if (!enabled) {
      readerMode = false;
      panel.setReaderMode(false, handleReaderToggle);
      if (document.pictureInPictureElement && document.exitPictureInPicture) {
        try { await document.exitPictureInPicture(); } catch (_) {}
      }
      const returnMode = readerReturnViewMode || settings.captionViewMode || "floating";
      readerReturnViewMode = null;
      panel.setViewMode(returnMode, handleViewModeToggle);
      panel.setPosition(settings.captionPosition);
      if (returnMode === "side") panel.setSideAnchor(videoElement());
      return;
    }

    const video = videoElement();
    if (!video || !document.pictureInPictureEnabled || typeof video.requestPictureInPicture !== "function") {
      panel.setStatus("Picture-in-Picture is not available for this video or browser.", true);
      return;
    }
    try {
      if (document.pictureInPictureElement !== video) await video.requestPictureInPicture();
      readerReturnViewMode = settings.captionViewMode === "side" ? "side" : "floating";
      readerMode = true;
      panel.setViewMode("side", handleViewModeToggle);
      panel.setReaderMode(true, handleReaderToggle);
      video.addEventListener("leavepictureinpicture", () => {
        if (!readerMode) return;
        readerMode = false;
        panel.setReaderMode(false, handleReaderToggle);
        const returnMode = readerReturnViewMode || settings.captionViewMode || "floating";
        readerReturnViewMode = null;
        panel.setViewMode(returnMode, handleViewModeToggle);
        panel.setPosition(settings.captionPosition);
        if (returnMode === "side") panel.setSideAnchor(videoElement());
      }, { once: true });
    } catch (error) {
      readerMode = false;
      panel.setReaderMode(false, handleReaderToggle);
      panel.setStatus(`Could not start Picture-in-Picture: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }

  function handleTimelineSeek(startMs) {
    const video = videoElement();
    if (video) video.currentTime = Math.max(0, startMs / 1000);
  }

  function handleTimelineWordClick(token, item) {
    handleWordClick(token, {
      caption: item.text || "",
      timestamp: item.timestamp || formatTimestamp((item.startMs || 0) / 1000),
      startMs: item.startMs
    });
  }

  function recordCaption(cue) {
    const groupStartMs = Number.isFinite(cue.groupStartMs) ? cue.groupStartMs : cue.startMs;
    ensureOverlay().setTimelineCurrent(groupStartMs);
    if (!studySession) return;
    const previousCount = studySession.captionsSeen.size;
    studySession.captionsSeen.add(cue.startMs);
    if (studySession.captionsSeen.size !== previousCount) publishStudySession();
  }

  function buildCaptionTimeline(trackCues) {
    return YRCaptions.captionTimeline(trackCues).map((item) => ({
      ...item,
      timestamp: formatTimestamp(item.startMs / 1000)
    }));
  }

  async function refreshCaptionTimeline() {
    const sequence = ++timelineRenderSequence;
    const snapshot = captionTimeline.slice();
    const panel = ensureOverlay();
    panel.setCaptionTimeline(snapshot, handleTimelineSeek, false, handleTimelineWordClick, vocabularyCacheReady);
    if (snapshot.length) {
      const enriched = await Promise.all(snapshot.map(async (item) => ({
        ...item,
        tokens: (item.tokens || await YRTokenizer.tokenize(item.text)).map((token) => ({
          ...token,
          known: !token.vocabulary || matcher.isKnown(token),
          studying: token.vocabulary && studyMatcher.isKnown(token)
        }))
      })));
      if (sequence !== timelineRenderSequence) return;
      captionTimeline = enriched;
      panel.setCaptionTimeline(
        captionTimeline,
        handleTimelineSeek,
        Boolean(settings.showFurigana),
        handleTimelineWordClick,
        vocabularyCacheReady
      );
    }
    const groupStartMs = currentCue
      ? (Number.isFinite(currentCue.groupStartMs) ? currentCue.groupStartMs : currentCue.startMs)
      : null;
    panel.setTimelineCurrent(groupStartMs);
  }

  function startStudySession(videoId) {
    if (!videoId || scanMode) return;
    studySession = {
      videoId,
      startedAt: Date.now(),
      captionsSeen: new Set(),
      wordClicks: 0,
      uniqueWords: new Set(),
      addedToStudy: 0,
      markedKnown: 0
    };
    publishStudySession();
  }

  function sessionSummary(completed = false) {
    if (!studySession) return { duration: "0:00", captionsViewed: 0, wordClicks: 0, uniqueWords: 0, addedToStudy: 0, markedKnown: 0 };
    const summary = {
      videoId: studySession.videoId,
      title: document.title.replace(/\s*-\s*YouTube\s*$/, ""),
      startedAt: new Date(studySession.startedAt).toISOString(),
      updatedAt: new Date().toISOString(),
      durationSeconds: Math.max(0, Math.round((Date.now() - studySession.startedAt) / 1000)),
      duration: formatTimestamp((Date.now() - studySession.startedAt) / 1000),
      captionsViewed: studySession.captionsSeen.size,
      wordClicks: studySession.wordClicks,
      uniqueWords: studySession.uniqueWords.size,
      addedToStudy: studySession.addedToStudy,
      markedKnown: studySession.markedKnown
    };
    if (completed) summary.endedAt = new Date().toISOString();
    return summary;
  }

  function publishStudySession() {
    if (studySession) sendRuntimeMessage({ type: "session.update", summary: sessionSummary() });
  }

  function finishStudySession() {
    if (!studySession) return;
    const summary = sessionSummary(true);
    studySession = null;
    sendRuntimeMessage({ type: "session.save", summary });
  }

  function difficultyLabel(percent) {
    if (percent >= 95) return "Comfortable";
    if (percent >= 90) return "Manageable";
    if (percent >= 80) return "Challenging";
    return "Difficult";
  }

  function completeScan(result, error = "") {
    if (!scanMode || scanFinished) return;
    scanFinished = true;
    clearTimeout(scanTimeout);
    sendRuntimeMessage({
      type: "scan.complete",
      originTabId: scanOriginTabId,
      videoId: currentVideoId || pageVideoId(),
      result,
      error
    });
  }

  function videoIdFromHref(value) {
    try {
      const url = new URL(value, location.origin);
      return url.searchParams.get("v") || url.pathname.match(/^\/shorts\/([^/?]+)/)?.[1] || null;
    } catch (_) {
      return null;
    }
  }

  function renderScanButton(button, videoId) {
    const result = scanCache[videoId];
    button.classList.toggle("yr-scanned", Boolean(result));
    button.classList.remove("yr-scan-error");
    button.textContent = result ? `${result.percent}% · ${result.label || difficultyLabel(result.percent)}` : "Scan difficulty";
    button.title = result
      ? `${result.known.toLocaleString()} of ${result.total.toLocaleString()} vocabulary occurrences known · click to rescan`
      : "Analyze this video's Japanese captions in a temporary background tab";
  }

  async function decorateHomePageTitles() {
    if (scanMode || location.pathname !== "/") return;
    const sequence = ++titleDecorationSequence;
    const revision = vocabularyDisplayRevision;
    const candidates = document.querySelectorAll([
      'a#video-title-link[href*="/watch?v="]',
      'a#video-title-link[href*="/shorts/"]',
      'a#video-title[href*="/watch?v="]',
      'a#video-title[href*="/shorts/"]',
      'a.yt-lockup-metadata-view-model__title[href*="/watch?v="]',
      'a.yt-lockup-metadata-view-model__title[href*="/shorts/"]',
      'a[href*="/watch?v="] > #video-title',
      'a[href*="/shorts/"] > #video-title',
      'h3 a[href*="/watch?v="]',
      'h3 a[href*="/shorts/"]'
    ].join(","));
    const titleElements = [...new Set([...candidates].map((candidate) => {
      if (candidate.matches("a")) return candidate.querySelector(":scope > #video-title") || candidate;
      return candidate;
    }))];

    await Promise.all(titleElements.map(async (titleElement) => {
      if (!titleElement.isConnected || titleElement.closest("#yr-caption-host")) return;
      const title = titleElement.textContent?.trim() || "";
      if (!title || !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(title)) return;
      if (titleElement.dataset.yrTitleText === title &&
          titleElement.dataset.yrVocabularyRevision === String(revision) &&
          titleElement.querySelector(":scope > .yr-page-title-token")) return;
      try {
        const tokens = await YRTokenizer.tokenize(title);
        if (sequence !== titleDecorationSequence || revision !== vocabularyDisplayRevision ||
            !titleElement.isConnected || titleElement.textContent?.trim() !== title) return;
        const fragment = document.createDocumentFragment();
        for (const token of tokens) {
          const span = document.createElement("span");
          span.className = "yr-page-title-token";
          span.textContent = token.surface || "";
          if (token.vocabulary) {
            if (studyMatcher.isKnown(token)) span.classList.add("yr-page-title-studying");
            else if (vocabularyCacheReady && !matcher.isKnown(token)) span.classList.add("yr-page-title-unknown");
            else if (vocabularyCacheReady) span.classList.add("yr-page-title-known");
          }
          fragment.append(span);
        }
        titleElement.replaceChildren(fragment);
        titleElement.dataset.yrTitleText = title;
        titleElement.dataset.yrVocabularyRevision = String(revision);
      } catch (_) {
        // Leave the original YouTube title untouched if local tokenization fails.
      }
    }));
  }

  function decorateThumbnailScanButtons() {
    if (scanMode) return;
    const anchors = document.querySelectorAll(
      'a[href*="/watch?v="], a[href*="/shorts/"]'
    );
    for (const anchor of anchors) {
      const isThumbnailLink = anchor.matches(
        "#thumbnail, .ytLockupViewModelContentImage, .yt-lockup-view-model__content-image, .reel-item-endpoint"
      ) || Boolean(anchor.closest("ytd-thumbnail, yt-thumbnail-view-model")) ||
        Boolean(anchor.querySelector("img, picture, yt-image, yt-core-image, yt-img-shadow"));
      if (!isThumbnailLink) continue;
      const videoId = videoIdFromHref(anchor.href);
      if (!videoId) continue;
      const existingButton = anchor.querySelector(":scope > .yr-scan-thumbnail-button");
      if (existingButton) {
        if (existingButton.dataset.videoId !== videoId) {
          existingButton.dataset.videoId = videoId;
          existingButton.disabled = false;
          renderScanButton(existingButton, videoId);
        }
        continue;
      }
      anchor.dataset.yrScanReady = "true";
      anchor.classList.add("yr-scan-anchor");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "yr-scan-thumbnail-button";
      button.dataset.videoId = videoId;
      renderScanButton(button, videoId);
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        button.disabled = true;
        button.textContent = "Scanning…";
        button.classList.remove("yr-scan-error");
        const response = await sendRuntimeMessage({ type: "scan.start", url: anchor.href });
        if (!response?.ok) {
          button.disabled = false;
          button.textContent = "Scan failed · Retry";
          button.classList.add("yr-scan-error");
          button.title = response?.error || "Could not start the scan.";
        }
      }, true);
      anchor.append(button);
    }
  }

  function scheduleThumbnailDecoration() {
    clearTimeout(scanDecorationTimer);
    scanDecorationTimer = setTimeout(() => {
      decorateThumbnailScanButtons();
      decorateHomePageTitles();
    }, 250);
  }

  async function initThumbnailScanner() {
    if (scanMode) return;
    decorateThumbnailScanButtons();
    decorateHomePageTitles();
    new MutationObserver(scheduleThumbnailDecoration).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["href"]
    });
    try {
      const response = await sendRuntimeMessage({ type: "scan.state" });
      if (response?.ok) {
        scanCache = response.cache || {};
        decorateThumbnailScanButtons();
        for (const button of document.querySelectorAll(".yr-scan-thumbnail-button[data-video-id]")) {
          renderScanButton(button, button.dataset.videoId);
        }
      }
    } catch (_) {
      // The action buttons should remain available even if cached scores fail to load.
    }
  }

  function receiveScanResult(message) {
    if (message?.type !== "scan.result" || !message.videoId) return;
    if (message.result) scanCache[message.videoId] = message.result;
    for (const button of document.querySelectorAll(`.yr-scan-thumbnail-button[data-video-id="${CSS.escape(message.videoId)}"]`)) {
      button.disabled = false;
      if (message.result) renderScanButton(button, message.videoId);
      else {
        button.textContent = "Scan failed · Retry";
        button.classList.add("yr-scan-error");
        button.title = message.error || "The video did not expose a usable Japanese caption track.";
      }
    }
  }

  function formatTimestamp(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(whole / 60);
    return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
  }

  function runtimeMessageWithTimeout(message, timeoutMs) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve(value);
      };
      const timeout = setTimeout(() => finish({
        ok: false,
        error: "Jisho did not respond within 12 seconds. Retry the lookup or open the direct Jisho result."
      }), timeoutMs);
      sendRuntimeMessage(message).then(finish);
    });
  }

  async function handleWordClick(token, contextOverride = null) {
    const lookupSequence = ++wordLookupSequence;
    if (studySession) {
      studySession.wordClicks += 1;
      studySession.uniqueWords.add(token.base || token.surface);
      publishStudySession();
    }
    const video = videoElement();
    if (settings.pauseOnClick && video && !video.paused) video.pause();
    const context = contextOverride || {
      caption: currentCue?.displayText || currentCue?.text || "",
      timestamp: formatTimestamp(video?.currentTime || (currentCue?.startMs || 0) / 1000)
    };
    ensureOverlay().showWordCard(token, context, { loading: true });
    const jishoUrl = `https://jisho.org/search/${encodeURIComponent(token.base)}`;
    const response = await runtimeMessageWithTimeout({ type: "jisho.lookup", value: token.base }, 12000);
    if (lookupSequence !== wordLookupSequence) return;
    if (!response?.ok) {
      ensureOverlay().showWordCard(token, context, {
        error: response?.error || "The Jisho lookup failed.",
        jishoUrl,
        onRetry: () => handleWordClick(token, contextOverride)
      });
      return;
    }
    const canAdd = Boolean(
      (settings.addDestinationType && settings.addDestinationId) ||
      (settings.knownDestinationType && settings.knownDestinationId)
    );
    const actions = browserWordActions(token, context);
    if (canAdd) {
      actions.push({
        label: "Renshuu…",
        onClick: (word, button) => resolveRenshuuEntry(word, button, token, context, response.url)
      });
    }
    ensureOverlay().showWordCard(token, context, {
      words: response.words,
      jishoUrl: response.url,
      actions
    });
  }

  function browserWordActions(token, context) {
    return [
      {
        label: "To study",
        onClick: (word, button) => addBrowserWord(word, button, token, "study")
      },
      {
        label: "Known",
        onClick: (word, button) => addBrowserWord(word, button, token, "known")
      }
    ];
  }

  async function addBrowserWord(word, button, token, target) {
    button.disabled = true;
    button.textContent = "Saving locally…";
    const response = await sendRuntimeMessage({ type: "vocabulary.localAdd", word, target });
    if (!response?.ok) {
      button.disabled = false;
      button.textContent = response?.error || "Local save failed";
      return;
    }
    if (studySession) {
      if (target === "known") studySession.markedKnown += 1;
      else studySession.addedToStudy += 1;
      publishStudySession();
    }
    studyMatcher = YRVocabulary.createMatcher(response.localStudy || []);
    matcher = YRVocabulary.createMatcher(
      mergeKnownEntries(response.cache?.entries || [], response.localKnown || []),
      settings.ignoreList
    );
    vocabularyCacheReady = Boolean(
      response.cache?.lastSync && response.cache?.destinationId === settings.knownSourceId
    ) || Boolean(response.localKnown?.length);
    vocabularyDisplayRevision += 1;
    await renderCue(currentCue);
    refreshCaptionTimeline();
    decorateHomePageTitles();
    if (target === "known") updateKnownPercentage();
    button.textContent = target === "known" ? "Saved: Known" : "Saved: To study";
    ensureOverlay().setStatus(target === "known"
      ? `${word.written} is now in your Known vocabulary.`
      : `${word.written} is now underlined as To study.`);
  }

  async function resolveRenshuuEntry(jishoWord, button, token, context, jishoUrl) {
    button.disabled = true;
    button.textContent = "Finding the matching Renshuu entry…";
    const response = await sendRuntimeMessage({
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
      actions.push({ label: "Renshuu To study", onClick: (word, addButton) => addWord(word, addButton, token, context, "study") });
    }
    if (settings.knownDestinationType && settings.knownDestinationId) {
      actions.push({ label: "Renshuu Known word", onClick: (word, addButton) => addWord(word, addButton, token, context, "known") });
    }
    actions.unshift(...browserWordActions(token, context));
    ensureOverlay().showWordCard(token, context, {
      words: response.words,
      jishoUrl,
      actions
    });
  }

  async function addWord(word, button, token, context, target) {
    button.disabled = true;
    button.textContent = "Adding…";
    const response = await sendRuntimeMessage({ type: "renshuu.add", word, target });
    if (!response?.ok) {
      button.disabled = false;
      button.textContent = response?.error || "Add failed";
      return;
    }
    if (studySession) {
      if (target === "known") studySession.markedKnown += 1;
      else studySession.addedToStudy += 1;
      publishStudySession();
    }
    studyMatcher = YRVocabulary.createMatcher(response.localStudy || []);
    if (target === "known" || response.knownUpdated) {
      const combinedKnown = mergeKnownEntries(response.cache.entries, response.localKnown || []);
      matcher = YRVocabulary.createMatcher(combinedKnown, settings.ignoreList);
      vocabularyCacheReady = true;
      updateKnownPercentage();
    }
    vocabularyDisplayRevision += 1;
    await renderCue(currentCue);
    refreshCaptionTimeline();
    decorateHomePageTitles();
    ensureOverlay().showWordCard(token, context, { words: [word] });
    const destination = target === "known"
      ? (settings.knownDestinationName || "the Known word destination")
      : (settings.addDestinationName || "the To study destination");
    ensureOverlay().setStatus(target === "study"
      ? `Added ${word.written} to ${destination}. It is now underlined in navy blue as a word to study.`
      : `Added ${word.written} to ${destination} and updated the known-word cache.`);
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
      sendRuntimeMessage({ type: "renshuu.state" })
    ]);
    if (!response?.ok) {
      ensureOverlay().setStatus(response?.error || "Could not load Renshuu settings.", true);
      return;
    }
    settings = response.settings || {};
    ensureOverlay().setFurigana(Boolean(settings.showFurigana), handleFuriganaToggle);
    ensureOverlay().setAppearance(settings.captionFontScale, settings.captionBackgroundOpacity, handleAppearanceChange);
    ensureOverlay().setToolbarHidden(Boolean(settings.toolbarHidden), handleToolbarToggle);
    ensureOverlay().setDragHandler(handleOverlayPosition);
    ensureOverlay().setViewMode(settings.captionViewMode, handleViewModeToggle);
    ensureOverlay().setReaderMode(false, handleReaderToggle);
    ensureOverlay().setPosition(settings.captionPosition);
    ensureOverlay().setPanelHandlers(handleViewModeToggle, handleReaderToggle);
    const cache = response.cache || { entries: [] };
    const syncedCacheReady = Boolean(cache.lastSync && cache.destinationId === settings.knownSourceId);
    const localKnownCount = response.localKnown?.length || 0;
    vocabularyCacheReady = syncedCacheReady || Boolean(localKnownCount);
    matcher = YRVocabulary.createMatcher(mergeKnownEntries(cache.entries, response.localKnown), settings.ignoreList);
    studyMatcher = YRVocabulary.createMatcher(response.localStudy || []);
    vocabularyDisplayRevision += 1;
    refreshCaptionTimeline();
    decorateHomePageTitles();
    document.documentElement.classList.toggle("yr-hide-youtube-captions", Boolean(settings.hideOriginalCaptions));
    document.documentElement.classList.toggle("yr-hide-vocabulary-underlines", settings.showVocabularyUnderlines === false);
    if (vocabularyCacheReady) {
      const sources = [
        syncedCacheReady ? `${cache.entries.length.toLocaleString()} synced Renshuu words` : "",
        localKnownCount ? `${localKnownCount.toLocaleString()} known words` : ""
      ].filter(Boolean).join(" + ");
      ensureOverlay().setStatus(`${sources} active · ${response.usage.count} Renshuu API calls today.`);
    } else {
      ensureOverlay().setStatus("Open the extension settings to add Known vocabulary or connect Renshuu.");
      if (scanMode) completeScan(null, "Sync a known-vocabulary source before scanning difficulty.");
    }
    if (currentCue) renderCue(currentCue);
    updateKnownPercentage();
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

    const workerResponse = await sendRuntimeMessage({ type: "captions.fetch", url: trackUrl });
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
    captionTimeline = [];
    timelineRenderSequence += 1;
    ensureOverlay().setCaptionTimeline(captionTimeline, handleTimelineSeek, false);
    statsSequence += 1;
    ensureOverlay().setKnownPercentage(null, "hidden");
    ensureOverlay().setStatus("Loading Japanese captions…");
    const response = await downloadTrack(trackUrl);
    if (sequence !== loadSequence) return;
    if (!response?.ok) {
      ensureOverlay().setStatus(response?.error || "Could not load captions.", true);
      if (scanMode) completeScan(null, response?.error || "Could not load captions.");
      return;
    }
    try {
      cues = YRCaptions.withJoinedDisplay(YRCaptions.parseCaptionData(response.body));
      captionTimeline = buildCaptionTimeline(cues);
      refreshCaptionTimeline();
      const cacheMessage = vocabularyCacheReady ? "Renshuu matching is active." : "Configure Renshuu settings to mark known words.";
      ensureOverlay().setStatus(`${cues.length.toLocaleString()} caption cues loaded. ${cacheMessage}`);
      updateKnownPercentage();
    } catch (error) {
      ensureOverlay().setStatus(`Could not parse captions: ${error.message}`, true);
      if (scanMode) completeScan(null, `Could not parse captions: ${error.message}`);
    }
  }

  function handlePlayerData(detail) {
    if (!isVideoPage()) return;
    const locationVideoId = pageVideoId();
    if (location.pathname.startsWith("/shorts/") && detail?.videoId && locationVideoId && detail.videoId !== locationVideoId) {
      return;
    }
    const tracks = YRCaptions.japaneseTracks(detail?.tracks);
    const firstTrack = tracks.find((track) => track.kind !== "asr") || tracks[0];
    const reportedVideoId = detail?.videoId || locationVideoId;
    const videoChanged = reportedVideoId && reportedVideoId !== currentVideoId;
    if (videoChanged) {
      if (readerMode) handleReaderToggle(false);
      finishStudySession();
      currentVideoId = reportedVideoId;
      currentTrackUrl = null;
      cues = [];
      statsSequence += 1;
      captionTimeline = [];
      timelineRenderSequence += 1;
      ensureOverlay().setCaptionTimeline(captionTimeline, handleTimelineSeek, false);
      startStudySession(reportedVideoId);
    }

    const panel = ensureOverlay();
    panel.setLayout(location.pathname.startsWith("/shorts/"));
    if (!firstTrack) {
      if (!videoChanged && currentTrackUrl && cues.length) return;
      panel.setTracks([], "", () => {});
      panel.setCaption("");
      panel.setKnownPercentage(null, "hidden");
      panel.setStatus("No Japanese caption track is available for this video.");
      if (scanMode) completeScan(null, "No Japanese caption track is available for this video.");
      return;
    }

    const selected = tracks.some((track) => track.baseUrl === currentTrackUrl) ? currentTrackUrl : firstTrack.baseUrl;
    panel.setTracks(tracks, selected, fetchTrack);
    if (selected !== currentTrackUrl) fetchTrack(selected);
  }

  async function start() {
    const stored = await chrome.storage.local.get("renshuuSettings");
    if (stored.renshuuSettings?.enabled === false) return;
    if (scanMode) scanTimeout = setTimeout(() => completeScan(null, "Caption scanning timed out."), 25000);

    document.addEventListener("youtube-renshuu:player-data", (event) => handlePlayerData(event.detail));
    document.dispatchEvent(new CustomEvent("youtube-renshuu:enable"));
    document.addEventListener("yt-navigate-start", () => {
    if (location.pathname.startsWith("/shorts/")) return;
    finishStudySession();
    loadSequence += 1;
    currentVideoId = null;
    currentTrackUrl = null;
    cues = [];
    captionTimeline = [];
    timelineRenderSequence += 1;
    overlay?.setCaptionTimeline(captionTimeline, handleTimelineSeek, false);
    statsSequence += 1;
    currentCue = null;
    overlay?.setCaption("");
    overlay?.setKnownPercentage(null, "hidden");
    overlay?.setStatus("Waiting for the next video…");
    });
    document.addEventListener("yt-navigate-finish", () => {
    if (isVideoPage()) return;
    finishStudySession();
    loadSequence += 1;
    currentVideoId = null;
    currentTrackUrl = null;
    cues = [];
    captionTimeline = [];
    timelineRenderSequence += 1;
    overlay?.setCaptionTimeline(captionTimeline, handleTimelineSeek, false);
    currentCue = null;
    overlay?.setCaption("");
    overlay?.setKnownPercentage(null, "hidden");
    });
    chrome.runtime.onMessage.addListener((message) => {
      receiveScanResult(message);
      return false;
    });
    window.addEventListener("pagehide", () => {
      if (readerMode) handleReaderToggle(false);
      finishStudySession();
    });
    setInterval(publishStudySession, 15_000);
    cancelAnimationFrame(animationFrame);
    renderLoop();
    loadVocabularyState().catch((error) => ensureOverlay().setStatus(error.message, true));
    initThumbnailScanner().catch(() => {});
  }

  start().catch(() => {});
})();
