const test = require("node:test");
const assert = require("node:assert/strict");
const { createMatcher, normalize } = require("../src/vocabulary-matcher.js");

test("matches dictionary form and reading against selected membership", () => {
  const matcher = createMatcher([{ written: "食べる", reading: "たべる", alternateForms: [] }]);
  assert.equal(matcher.isKnown({ surface: "食べ", base: "食べる", reading: "たべ" }), true);
  assert.equal(matcher.isKnown({ surface: "飲み", base: "飲む", reading: "のみ" }), false);
});

test("normalizes width and katakana/hiragana", () => {
  assert.equal(normalize(" カタカナ "), "かたかな");
  assert.equal(normalize("ＡＢＣ"), "ABC");
});

test("supports an explicit ignore list", () => {
  const matcher = createMatcher([], ["今日"]);
  assert.equal(matcher.isKnown({ surface: "今日", base: "今日", reading: "きょう" }), true);
});
