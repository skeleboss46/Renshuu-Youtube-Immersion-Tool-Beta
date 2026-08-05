const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const kuromoji = require("kuromoji");
const helpers = require("../src/tokenizer.js");

let tokenizer;
test.before(async () => {
  tokenizer = await new Promise((resolve, reject) => {
    kuromoji.builder({ dicPath: path.join(__dirname, "../node_modules/kuromoji/dict") }).build((error, built) =>
      error ? reject(error) : resolve(built)
    );
  });
});

function vocabularyForms(text) {
  return helpers.mapTokens(text, tokenizer.tokenize(text)).filter((token) => token.vocabulary).map((token) => token.base);
}

test("reduces common verb and adjective conjugations", () => {
  assert.deepEqual(vocabularyForms("飲みました"), ["飲む"]);
  assert.deepEqual(vocabularyForms("食べている"), ["食べる"]);
  assert.deepEqual(vocabularyForms("高かった"), ["高い"]);
  assert.deepEqual(vocabularyForms("行かなかった"), ["行く"]);
});

test("describes conjugation across verbs, adjectives, and copular expressions", () => {
  const analyses = (text) => helpers.mapTokens(text, tokenizer.tokenize(text))
    .filter((token) => token.vocabulary)
    .map((token) => [token.base, token.derivedForm, token.conjugatedExpression, token.conjugationDescription]);
  assert.deepEqual(analyses("やりたかった"), [["やる", "やりたい", "やりたかった", "desiderative (-たい) + past (-た)"]]);
  assert.deepEqual(analyses("飲みました"), [["飲む", "飲みます", "飲みました", "polite (-ます) + past (-た)"]]);
  assert.deepEqual(analyses("高くなかった"), [["高い", "高くない", "高くなかった", "adjective negative (-くない) + past (-た)"]]);
  assert.deepEqual(analyses("綺麗だった"), [["綺麗", "綺麗", "綺麗だった", "plain copular past"]]);
  assert.deepEqual(analyses("学生でした"), [["学生", "学生", "学生でした", "polite copular past"]]);
});

test("filters particles, auxiliaries, punctuation, and numbers", () => {
  const tokens = helpers.mapTokens("私は123を食べました。", tokenizer.tokenize("私は123を食べました。"));
  assert.deepEqual(tokens.filter((token) => token.vocabulary).map((token) => token.base), ["私", "食べる"]);
});

test("preserves the exact visible caption surface", () => {
  const text = "  高かったね。";
  assert.equal(helpers.mapTokens(text, tokenizer.tokenize(text)).map((token) => token.surface).join(""), text);
});
