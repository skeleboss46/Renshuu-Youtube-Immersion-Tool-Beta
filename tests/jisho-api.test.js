const test = require("node:test");
const assert = require("node:assert/strict");

const localData = {};
global.chrome = {
  storage: {
    local: {
      async get(keys) {
        const result = {};
        for (const key of Array.isArray(keys) ? keys : [keys]) result[key] = localData[key];
        return result;
      },
      async set(values) { Object.assign(localData, values); },
      async remove(keys) { for (const key of keys) delete localData[key]; }
    }
  }
};

require("../src/storage.js");
require("../src/jisho-api.js");

test.beforeEach(() => {
  for (const key of Object.keys(localData)) delete localData[key];
});

test("maps Jisho JSON into the existing word-card shape", () => {
  const word = YRJisho.normalizeEntry({
    slug: "食べる",
    japanese: [{ word: "食べる", reading: "たべる" }],
    senses: [{ english_definitions: ["to eat"], parts_of_speech: ["Ichidan verb"] }]
  }, "食べる");
  assert.equal(word.written, "食べる");
  assert.equal(word.reading, "たべる");
  assert.deepEqual(word.meanings, ["to eat"]);
  assert.match(word.jishoUrl, /^https:\/\/jisho\.org\/search\//);
});

test("deduplicates simultaneous Jisho lookups and caches success", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return {
      ok: true,
      async json() {
        return { data: [{
          slug: "飲む",
          japanese: [{ word: "飲む", reading: "のむ" }],
          senses: [{ english_definitions: ["to drink"], parts_of_speech: ["Godan verb"] }]
        }] };
      }
    };
  };
  const [first, second] = await Promise.all([YRJisho.lookup("飲む"), YRJisho.lookup("飲む")]);
  const third = await YRJisho.lookup("飲む");
  assert.equal(calls, 1);
  assert.deepEqual(first, second);
  assert.deepEqual(second, third);
});
