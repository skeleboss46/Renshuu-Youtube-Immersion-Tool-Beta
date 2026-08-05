(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YRCaptions = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function parseJson3(text) {
    if (typeof text === "string" && !text.trim()) {
      throw new Error("Caption response was empty.");
    }
    const payload = typeof text === "string" ? JSON.parse(text) : text;
    if (!payload || !Array.isArray(payload.events)) {
      throw new Error("Caption response was not YouTube JSON3 data.");
    }
    return (payload.events || [])
      .filter((event) => Number.isFinite(event.tStartMs) && Array.isArray(event.segs))
      .map((event) => ({
        startMs: event.tStartMs,
        endMs: event.tStartMs + (event.dDurationMs || 0),
        text: event.segs.map((segment) => segment.utf8 || "").join("").replace(/\n/g, "\n").trim()
      }))
      .filter((cue) => cue.text.length > 0)
      .sort((a, b) => a.startMs - b.startMs);
  }

  function parseXml(text) {
    if (typeof DOMParser === "undefined") throw new Error("XML captions require a browser DOM parser.");
    const document = new DOMParser().parseFromString(text, "text/xml");
    if (document.querySelector("parsererror")) throw new Error("Caption XML was incomplete.");

    const transcriptCues = [...document.querySelectorAll("transcript > text")].map((node) => {
      const startMs = Number(node.getAttribute("start")) * 1000;
      return {
        startMs,
        endMs: startMs + Number(node.getAttribute("dur") || 0) * 1000,
        text: (node.textContent || "").trim()
      };
    });
    if (transcriptCues.length) return transcriptCues.filter((cue) => cue.text);

    return [...document.querySelectorAll("body p[t]")]
      .map((node) => {
        const startMs = Number(node.getAttribute("t"));
        return {
          startMs,
          endMs: startMs + Number(node.getAttribute("d") || 0),
          text: (node.textContent || "").trim()
        };
      })
      .filter((cue) => Number.isFinite(cue.startMs) && cue.text);
  }

  function parseCaptionData(text) {
    const trimmed = typeof text === "string" ? text.trim() : "";
    if (!trimmed) throw new Error("Caption response was empty.");
    return trimmed.startsWith("<") ? parseXml(trimmed) : parseJson3(trimmed);
  }

  function activeCue(cues, timeMs) {
    let low = 0;
    let high = cues.length - 1;
    let candidate = null;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (cues[middle].startMs <= timeMs) {
        candidate = cues[middle];
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    return candidate && timeMs < candidate.endMs ? candidate : null;
  }

  function japaneseTracks(tracks) {
    return (tracks || []).filter((track) => /^ja(?:-|$)/i.test(track.languageCode || ""));
  }

  return { parseJson3, parseCaptionData, activeCue, japaneseTracks };
});
