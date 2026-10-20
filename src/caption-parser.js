(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YRCaptions = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function cleanCaptionText(value) {
    return String(value || "")
      .replace(/\r/g, "")
      .replace(/\[[^\]\n]*\]/g, "")
      .replace(/［[^］\n]*］/g, "")
      .replace(/【[^】\n]*】/g, "")
      .replace(/[♪♫♬♩]+/g, "")
      .split("\n")
      .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
      .filter(Boolean)
      .join("\n")
      .trim();
  }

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
        text: cleanCaptionText(event.segs.map((segment) => segment.utf8 || "").join(""))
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
        text: cleanCaptionText(node.textContent)
      };
    });
    if (transcriptCues.length) return transcriptCues.filter((cue) => cue.text);

    return [...document.querySelectorAll("body p[t]")]
      .map((node) => {
        const startMs = Number(node.getAttribute("t"));
        return {
          startMs,
          endMs: startMs + Number(node.getAttribute("d") || 0),
          text: cleanCaptionText(node.textContent)
        };
      })
      .filter((cue) => Number.isFinite(cue.startMs) && cue.text);
  }

  function parseCaptionData(text) {
    const trimmed = typeof text === "string" ? text.trim() : "";
    if (!trimmed) throw new Error("Caption response was empty.");
    return trimmed.startsWith("<") ? parseXml(trimmed) : parseJson3(trimmed);
  }

  function withJoinedDisplay(cues, options = {}) {
    const maxGapMs = Number(options.maxGapMs) || 1500;
    const maxLength = Number(options.maxLength) || 90;
    let carried = "";
    let groupStartMs = null;
    let previous = null;

    return (cues || []).map((cue) => {
      const gap = previous ? cue.startMs - previous.endMs : Infinity;
      const previousComplete = /[。！？!?…」』”"）)]$/.test(carried);
      const canJoin = previous && gap >= -1000 && gap <= maxGapMs && !previousComplete &&
        (carried.length + cue.text.length) <= maxLength;
      if (canJoin) {
        const needsSpace = /[A-Za-z0-9]$/.test(carried) && /^[A-Za-z0-9]/.test(cue.text);
        carried = `${carried}${needsSpace ? " " : ""}${cue.text}`;
      } else {
        carried = cue.text;
        groupStartMs = cue.startMs;
      }
      previous = cue;
      return { ...cue, displayText: carried, groupStartMs };
    });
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
    // Keep the most recently spoken caption visible through timing gaps. It is
    // replaced only when the next cue begins (or the track/video is cleared).
    return candidate;
  }

  function captionTimeline(cues) {
    const grouped = new Map();
    for (const cue of cues || []) {
      const startMs = Number.isFinite(cue.groupStartMs) ? cue.groupStartMs : cue.startMs;
      grouped.set(startMs, { startMs, text: cue.displayText || cue.text });
    }
    return [...grouped.values()].sort((a, b) => a.startMs - b.startMs);
  }

  function japaneseTracks(tracks) {
    return (tracks || []).filter((track) => /^ja(?:-|$)/i.test(track.languageCode || ""));
  }

  return { cleanCaptionText, parseJson3, parseCaptionData, withJoinedDisplay, activeCue, captionTimeline, japaneseTracks };
});
