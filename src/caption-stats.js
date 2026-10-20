(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YRCaptionStats = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  async function calculate(cues, tokenize, matcher, shouldContinue = () => true) {
    let known = 0;
    let total = 0;

    for (let index = 0; index < (cues || []).length; index += 1) {
      if (!shouldContinue()) return null;
      const tokens = await tokenize(cues[index].text || "");
      if (!shouldContinue()) return null;
      for (const token of tokens) {
        if (!token.vocabulary) continue;
        total += 1;
        if (matcher.isKnown(token)) known += 1;
      }
      if (index > 0 && index % 50 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }

    return { known, total, percent: total ? Math.round((known / total) * 100) : 0 };
  }

  return { calculate };
});
