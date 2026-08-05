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
require("../src/renshuu-api.js");

function jsonResponse(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, async text() { return data == null ? "" : JSON.stringify(data); } };
}

test.beforeEach(async () => {
  for (const key of Object.keys(localData)) delete localData[key];
  await YRStorage.saveSettings({
    apiKey: "test-key",
    knownSourceType: "schedule", knownSourceId: "42",
    addDestinationType: "schedule", addDestinationId: "42"
  });
});

test("sync follows pagination and records one call per page", async () => {
  const paths = [];
  global.fetch = async (url) => {
    paths.push(new URL(url).pathname + new URL(url).search);
    const page = new URL(url).searchParams.get("pg");
    return jsonResponse({ contents: {
      total_pg: 2,
      terms: [{ id: page, kanji_full: page === "1" ? "食べる" : "飲む", hiragana_full: page === "1" ? "たべる" : "のむ", def: [] }]
    } });
  };

  const cache = await YRRenshuu.syncVocabulary(await YRStorage.getSettings());
  assert.equal(cache.entries.length, 2);
  assert.deepEqual(paths, ["/v1/schedule/42/list?group=studied&pg=1", "/v1/schedule/42/list?group=studied&pg=2"]);
  assert.equal(cache.membershipScope, "studied");
  assert.equal((await YRStorage.getUsage()).count, 2);
});

test("simultaneous identical searches share one API request and then hit cache", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return jsonResponse({ words: [{ id: "9", kanji_full: "行く", hiragana_full: "いく", def: ["to go"] }] });
  };

  const [first, second] = await Promise.all([YRRenshuu.searchWord("行く"), YRRenshuu.searchWord("行く")]);
  const third = await YRRenshuu.searchWord("行く");
  assert.equal(calls, 1);
  assert.deepEqual(first, second);
  assert.deepEqual(second, third);
});

test("adding an unstudied schedule word does not mark it known", async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, method: options.method };
    return jsonResponse(null);
  };
  await YRStorage.saveVocabularyCache({ entries: [], lastSync: new Date().toISOString(), destinationType: "schedule", destinationId: "42" });
  const word = { id: "77", written: "高い", reading: "たかい", meanings: ["high"], partOfSpeech: "adjective", alternateForms: [] };

  const result = await YRRenshuu.addWord(word);
  assert.equal(request.method, "PUT");
  assert.equal(new URL(request.url).pathname, "/v1/word/77");
  assert.equal(new URL(request.url).searchParams.get("sched_id"), "42");
  assert.equal(result.knownUpdated, false);
  assert.deepEqual(result.cache.entries, []);
  assert.deepEqual((await YRStorage.getVocabularyCache()).entries, []);
});

test("adding to the same personal list used as known updates membership immediately", async () => {
  await YRStorage.saveSettings({
    apiKey: "test-key",
    knownSourceType: "list", knownSourceId: "8",
    addDestinationType: "list", addDestinationId: "8"
  });
  global.fetch = async () => jsonResponse(null);
  await YRStorage.saveVocabularyCache({ entries: [], lastSync: new Date().toISOString(), destinationType: "list", destinationId: "8", membershipScope: "all" });
  const word = { id: "88", written: "飲む", reading: "のむ", meanings: ["to drink"], alternateForms: [] };
  const result = await YRRenshuu.addWord(word);
  assert.equal(result.knownUpdated, true);
  assert.deepEqual(result.cache.entries, [word]);
});

test("Known word uses its separate destination", async () => {
  await YRStorage.saveSettings({
    apiKey: "test-key",
    knownSourceType: "my_words", knownSourceId: "vocab",
    addDestinationType: "schedule", addDestinationId: "42",
    knownDestinationType: "schedule", knownDestinationId: "99"
  });
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = url;
    return jsonResponse(null);
  };
  await YRStorage.saveVocabularyCache({ entries: [], lastSync: new Date().toISOString(), destinationType: "my_words", destinationId: "vocab" });
  const word = { id: "101", written: "知る", reading: "しる", meanings: ["to know"], alternateForms: [] };
  const result = await YRRenshuu.addWord(word, "known");
  assert.equal(new URL(requestedUrl).searchParams.get("sched_id"), "99");
  assert.equal(result.knownUpdated, true);
});

test("local known words persist and deduplicate by Renshuu ID", async () => {
  const first = { id: "5", written: "見る", reading: "みる", meanings: [] };
  const updated = { ...first, meanings: ["to see"] };
  await YRStorage.addLocalKnownWord(first);
  await YRStorage.addLocalKnownWord(updated);
  const words = await YRStorage.getLocalKnownWords();
  assert.equal(words.length, 1);
  assert.deepEqual(words[0].meanings, ["to see"]);
  assert.equal(words[0].localKnown, true);
});

test("My Words source uses the documented all-studied vocabulary endpoint", async () => {
  await YRStorage.saveSettings({ apiKey: "test-key", knownSourceType: "my_words", knownSourceId: "vocab" });
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = url;
    return jsonResponse({ contents: { total_pg: 1, terms: [] } });
  };
  const cache = await YRRenshuu.syncVocabulary(await YRStorage.getSettings());
  assert.equal(new URL(requestedUrl).pathname, "/v1/list/all/vocab");
  assert.equal(cache.membershipScope, "all-studied-vocabulary");
});

test("concurrent call accounting does not lose increments", async () => {
  await Promise.all([YRStorage.recordApiCall(), YRStorage.recordApiCall(), YRStorage.recordApiCall()]);
  assert.equal((await YRStorage.getUsage()).count, 3);
});

test("daily usage resets at fixed GMT-8 midnight", () => {
  const before = Date.parse("2026-08-05T07:59:59Z");
  const after = Date.parse("2026-08-05T08:00:00Z");
  assert.equal(YRStorage.usageDayKey(before), "2026-08-04");
  assert.equal(YRStorage.usageDayKey(after), "2026-08-05");
  assert.equal(YRStorage.nextUsageReset(before), after);
});

test("standard and Pro modes enforce 500 and 2,000 call limits", async () => {
  localData.apiUsage = { date: YRStorage.usageDayKey(), count: 500 };
  await assert.rejects(() => YRStorage.recordApiCall(), /500-call/);
  await YRStorage.saveSettings({ apiKey: "test-key", proMode: true });
  const usage = await YRStorage.recordApiCall();
  assert.equal(usage.count, 501);
  assert.equal(await YRStorage.getDailyLimit(), 2000);
});
