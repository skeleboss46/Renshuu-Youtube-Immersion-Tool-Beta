(() => {
  const EVENT_NAME = "youtube-renshuu:player-data";
  const FETCH_EVENT = "youtube-renshuu:caption-fetch";
  const FETCH_RESULT_EVENT = "youtube-renshuu:caption-fetch-result";
  const ENABLE_EVENT = "youtube-renshuu:enable";
  let active = false;
  let lastPayload = "";
  let allowedCaptionUrls = new Set();
  const capturedCaptions = new Map();
  const pendingCaptionRequests = new Map();

  function isTimedTextUrl(value) {
    try {
      return new URL(value, location.href).pathname.includes("/api/timedtext");
    } catch (_) {
      return false;
    }
  }

  function captionIdentity(value) {
    try {
      const url = new URL(value, location.href);
      return ["v", "lang", "tlang", "kind", "name"]
        .map((key) => `${key}=${url.searchParams.get(key) || ""}`)
        .join("&");
    } catch (_) {
      return "";
    }
  }

  function rememberCaption(url, body) {
    if (!isTimedTextUrl(url) || typeof body !== "string" || !body.trim()) return;
    const identity = captionIdentity(url);
    capturedCaptions.set(identity, { body, capturedAt: Date.now() });
    const pending = pendingCaptionRequests.get(identity) || [];
    for (const item of pending) {
      clearTimeout(item.timeout);
      document.dispatchEvent(new CustomEvent(FETCH_RESULT_EVENT, {
        detail: { requestId: item.requestId, ok: true, status: 200, body, source: "youtube-player" }
      }));
    }
    pendingCaptionRequests.delete(identity);
  }

  function activate() {
    if (active) return;
    active = true;
    // Install only after the isolated bootstrap confirms that the extension
    // is enabled. The public Data API cannot download captions for videos the
    // user does not own, while the player is authorized to receive them.
    const nativeFetch = window.fetch;
    window.fetch = async function (...args) {
    const response = await nativeFetch.apply(this, args);
    const requestedUrl = typeof args[0] === "string" ? args[0] : args[0]?.url;
    const responseUrl = response.url || requestedUrl;
    if (isTimedTextUrl(responseUrl)) {
      response.clone().text().then((body) => rememberCaption(responseUrl, body)).catch(() => {});
    }
    return response;
  };

    const nativeOpen = XMLHttpRequest.prototype.open;
    const nativeSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__yrCaptionUrl = String(url);
    return nativeOpen.call(this, method, url, ...rest);
  };
    XMLHttpRequest.prototype.send = function (...args) {
    if (isTimedTextUrl(this.__yrCaptionUrl)) {
      this.addEventListener("load", () => {
        try {
          let body = "";
          if (!this.responseType || this.responseType === "text") body = this.responseText;
          else if (this.responseType === "json") body = JSON.stringify(this.response);
          rememberCaption(this.responseURL || this.__yrCaptionUrl, body);
        } catch (_) {
          // Some response types deliberately disallow responseText access.
        }
      }, { once: true });
    }
    return nativeSend.apply(this, args);
  };

  function getPlayerResponse() {
    try {
      const activeShortPlayer = document.querySelector(
        "ytd-reel-video-renderer[is-active] #movie_player, ytd-reel-video-renderer[active] #movie_player"
      );
      const videos = [...document.querySelectorAll("video")];
      const playingVideo = videos.find((video) => !video.paused && !video.ended);
      const visibleVideo = videos
        .map((video) => {
          const rect = video.getBoundingClientRect();
          const width = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
          const height = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
          return { video, visibleArea: width * height };
        })
        .sort((a, b) => b.visibleArea - a.visibleArea)[0]?.video;
      const player = activeShortPlayer || playingVideo?.closest(".html5-video-player") ||
        visibleVideo?.closest(".html5-video-player") || document.getElementById("movie_player");
      const response = player?.getPlayerResponse?.();
      if (response) return response;
    } catch (_) {
      // The player may be between videos during YouTube SPA navigation.
    }
    return window.ytInitialPlayerResponse || null;
  }

  function publish() {
    const response = getPlayerResponse();
    const shortId = location.pathname.match(/^\/shorts\/([^/?]+)/)?.[1] || null;
    const videoId = response?.videoDetails?.videoId || new URL(location.href).searchParams.get("v") || shortId;
    const tracks = response?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    allowedCaptionUrls = new Set(tracks.map((track) => track.baseUrl));
    const payload = JSON.stringify({
      videoId,
      tracks: tracks.map((track) => ({
        baseUrl: track.baseUrl,
        languageCode: track.languageCode,
        name: track.name?.simpleText || track.name?.runs?.map((run) => run.text).join("") || track.languageCode,
        kind: track.kind || "",
        isTranslatable: Boolean(track.isTranslatable)
      }))
    });

    if (payload !== lastPayload) {
      lastPayload = payload;
      document.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: JSON.parse(payload) }));
    }
  }

  async function fetchCaptions(event) {
    const requestId = event.detail?.requestId;
    const requestedUrl = event.detail?.url;
    if (!requestId || !allowedCaptionUrls.has(requestedUrl)) return;

    try {
      const captured = capturedCaptions.get(captionIdentity(requestedUrl));
      if (captured?.body) {
        document.dispatchEvent(new CustomEvent(FETCH_RESULT_EVENT, {
          detail: { requestId, ok: true, status: 200, body: captured.body, source: "youtube-player" }
        }));
        return;
      }

      const url = new URL(requestedUrl);
      url.searchParams.set("fmt", "json3");
      const response = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json, text/plain, */*" }
      });
      const body = response.ok ? await response.text() : "";
      if (response.ok && !body.trim()) {
        const identity = captionIdentity(requestedUrl);
        const item = { requestId };
        item.timeout = setTimeout(() => {
          const pending = pendingCaptionRequests.get(identity) || [];
          pendingCaptionRequests.set(identity, pending.filter((entry) => entry !== item));
          document.dispatchEvent(new CustomEvent(FETCH_RESULT_EVENT, {
            detail: {
              requestId,
              ok: false,
              status: response.status,
              body: "",
              error: "YouTube did not expose its player caption response. Make sure YouTube's CC button is on and captions are visibly changing."
            }
          }));
        }, 9000);
        pendingCaptionRequests.set(identity, [...(pendingCaptionRequests.get(identity) || []), item]);
        return;
      }
      document.dispatchEvent(new CustomEvent(FETCH_RESULT_EVENT, {
        detail: {
          requestId,
          ok: response.ok && body.trim().length > 0,
          status: response.status,
          body,
          error: response.ok
            ? "YouTube's duplicate caption request was empty. Turn YouTube captions on, wait for text to appear, then reload this extension."
            : `YouTube caption request failed (${response.status}).`
        }
      }));
    } catch (error) {
      document.dispatchEvent(new CustomEvent(FETCH_RESULT_EVENT, {
        detail: { requestId, ok: false, body: "", error: error instanceof Error ? error.message : String(error) }
      }));
    }
  }

    document.addEventListener("yt-navigate-finish", () => {
    // Shorts can reuse player objects and payloads across navigation. Force the
    // current Short to be published again after YouTube finishes navigating.
    lastPayload = "";
    setTimeout(publish, 0);
  });
    document.addEventListener("yt-player-updated", publish);
    document.addEventListener(FETCH_EVENT, fetchCaptions);
    window.addEventListener("popstate", () => setTimeout(publish, 0));
    setInterval(publish, 1000);
    publish();
  }

  document.addEventListener(ENABLE_EVENT, activate);
})();
