const test = require("node:test");
const assert = require("node:assert/strict");
const { parseJson3, activeCue, japaneseTracks } = require("../src/caption-parser.js");

test("parses segmented JSON3 caption cues", () => {
  const cues = parseJson3({ events: [{ tStartMs: 1000, dDurationMs: 1500, segs: [{ utf8: "日本" }, { utf8: "語" }] }] });
  assert.deepEqual(cues, [{ startMs: 1000, endMs: 2500, text: "日本語" }]);
});

test("rejects empty or non-caption responses clearly", () => {
  assert.throws(() => parseJson3(""), /empty/);
  assert.throws(() => parseJson3("{}"), /not YouTube JSON3/);
});

test("finds a cue after seeking and respects cue end", () => {
  const cues = [
    { startMs: 0, endMs: 1000, text: "一" },
    { startMs: 3000, endMs: 4500, text: "二" }
  ];
  assert.equal(activeCue(cues, 3200).text, "二");
  assert.equal(activeCue(cues, 2000), null);
  assert.equal(activeCue(cues, 4500), null);
});

test("selects Japanese and Japanese-region tracks only", () => {
  const tracks = japaneseTracks([{ languageCode: "en" }, { languageCode: "ja" }, { languageCode: "ja-JP" }]);
  assert.deepEqual(tracks.map((track) => track.languageCode), ["ja", "ja-JP"]);
});
