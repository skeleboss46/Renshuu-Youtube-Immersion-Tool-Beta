(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.YRTokenizer = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  let tokenizerPromise;

  function init() {
    if (tokenizerPromise) return tokenizerPromise;
    tokenizerPromise = new Promise((resolve, reject) => {
      if (!globalThis.kuromoji) {
        reject(new Error("The local Japanese tokenizer did not load."));
        return;
      }
      const dicPath = chrome.runtime.getURL("vendor/kuromoji/dict/");
      globalThis.kuromoji.builder({ dicPath }).build((error, tokenizer) => {
        if (error) reject(error);
        else resolve(tokenizer);
      });
    });
    return tokenizerPromise;
  }

  function katakanaToHiragana(value) {
    return String(value || "").replace(/[ァ-ヶ]/g, (character) =>
      String.fromCharCode(character.charCodeAt(0) - 0x60)
    );
  }

  function isVocabularyToken(token) {
    if (!token?.surface_form || !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(token.surface_form)) return false;
    if (["助詞", "助動詞", "記号", "フィラー"].includes(token.pos)) return false;
    if (token.pos === "名詞" && token.pos_detail_1 === "数") return false;
    if (token.pos === "動詞" && ["非自立", "接尾"].includes(token.pos_detail_1)) return false;
    return true;
  }

  function mapTokens(text, rawTokens) {
    const pieces = [];
    let cursor = 0;
    for (const token of rawTokens) {
      const start = Math.max(cursor, Number(token.word_position || 1) - 1);
      if (start > cursor) pieces.push({ surface: text.slice(cursor, start), vocabulary: false });
      const surface = token.surface_form || "";
      const base = token.basic_form && token.basic_form !== "*" ? token.basic_form : surface;
      pieces.push({
        surface,
        base,
        reading: katakanaToHiragana(token.reading && token.reading !== "*" ? token.reading : surface),
        partOfSpeech: token.pos || "",
        partOfSpeechDetail: token.pos_detail_1 || "",
        conjugationType: token.conjugated_type && token.conjugated_type !== "*" ? token.conjugated_type : "",
        conjugationForm: token.conjugated_form && token.conjugated_form !== "*" ? token.conjugated_form : "",
        vocabulary: isVocabularyToken(token)
      });
      cursor = start + surface.length;
    }
    if (cursor < text.length) pieces.push({ surface: text.slice(cursor), vocabulary: false });
    annotateConjugations(pieces);
    return pieces;
  }

  function annotateConjugations(pieces) {
    for (let index = 0; index < pieces.length; index += 1) {
      const token = pieces[index];
      if (!token.vocabulary) continue;
      let expression = token.surface;
      let hasAttachedGrammar = false;
      const grammarComponents = [];
      for (let next = index + 1; next < pieces.length; next += 1) {
        const follower = pieces[next];
        const isAttachedGrammar = follower.partOfSpeech === "助動詞" ||
          (follower.partOfSpeech === "助詞" && ["て", "で", "ば"].includes(follower.surface)) ||
          (follower.partOfSpeech === "動詞" && follower.partOfSpeechDetail === "非自立");
        if (!isAttachedGrammar) break;
        expression += follower.surface;
        hasAttachedGrammar = true;
        grammarComponents.push({
          surface: follower.surface,
          base: follower.base,
          partOfSpeech: follower.partOfSpeech,
          conjugationForm: follower.conjugationForm
        });
      }
      if (!token.conjugationForm && !hasAttachedGrammar) continue;
      token.conjugatedExpression = expression;
      token.grammarComponents = grammarComponents;
      const analysis = analyzeConjugation(token, grammarComponents);
      token.derivedForm = analysis.derivedForm;
      token.conjugationDescription = analysis.description;
    }
  }

  function analyzeConjugation(token, components) {
    const bases = components.map((component) => component.base);
    const desire = bases.includes("たい");
    const polite = bases.includes("ます");
    const negative = bases.includes("ない");
    const past = bases.includes("た") || /[ただ]$/.test(token.conjugatedExpression);
    const progressive = bases.includes("いる") && components.some((component) => ["て", "で"].includes(component.surface));
    let derivedForm = token.base;
    if (desire) derivedForm = `${token.surface}たい`;
    else if (polite) derivedForm = `${token.surface}ます`;
    else if (negative) derivedForm = `${token.surface}ない`;
    else if (progressive) derivedForm = token.conjugatedExpression;

    const layers = [];
    if (desire) layers.push("desiderative (-たい)");
    if (progressive) layers.push("progressive/resultative (-ている)");
    if (polite) layers.push("polite (-ます)");
    if (negative) layers.push(token.partOfSpeech === "形容詞" ? "adjective negative (-くない)" : "negative (-ない)");
    if (past) layers.push("past (-た)");
    const meaningfulChain = desire || progressive || polite || negative;
    return {
      derivedForm,
      description: meaningfulChain
        ? layers.join(" + ")
        : describeConjugation(token.conjugatedExpression, token.conjugationForm, token.partOfSpeech)
    };
  }

  function describeConjugation(expression, form, partOfSpeech) {
    if (/(?:では|じゃ)ありませんでした$/.test(expression)) return "polite negative copular past";
    if (/(?:では|じゃ)ありません$/.test(expression)) return "polite negative copular non-past";
    if (/じゃなかった$/.test(expression)) return "plain negative copular past";
    if (/でした$/.test(expression)) return "polite copular past";
    if (/だった$/.test(expression)) return "plain copular past";
    if (/です$/.test(expression)) return "polite copular non-past";
    if (/だ$/.test(expression) && partOfSpeech !== "動詞") return "plain copular non-past";
    if (/ませんでした$/.test(expression)) return "polite negative past";
    if (/ました$/.test(expression)) return "polite past";
    if (/ません$/.test(expression)) return "polite negative non-past";
    if (/ます$/.test(expression)) return "polite non-past";
    if (/[てで]い(?:ました|た)$/.test(expression)) return "progressive/resultative past";
    if (/[てで]い(?:る|ます)$/.test(expression)) return "progressive/resultative non-past";
    if (partOfSpeech === "形容詞" && /くなかった$/.test(expression)) return "adjective negative past";
    if (partOfSpeech === "形容詞" && /くない$/.test(expression)) return "adjective negative non-past";
    if (/なかった$/.test(expression)) return "plain negative past";
    if (/ない$/.test(expression)) return "plain negative non-past";
    if (partOfSpeech === "形容詞" && /かった$/.test(expression)) return "adjective past";
    if (/[ただ]$/.test(expression)) return "plain past";
    if (/[てで]$/.test(expression)) return "te-form";
    const friendlyForms = {
      "基本形": "dictionary/plain form",
      "未然形": "irrealis/negative stem",
      "連用形": "continuative/stem form",
      "仮定形": "conditional stem",
      "命令形": "imperative form",
      "連体形": "attributive form"
    };
    return friendlyForms[form] || form || "form not identified";
  }

  function conjugationBreakdown(token) {
    if (!token || token.partOfSpeech !== "動詞") return null;
    const expression = token.conjugatedExpression || token.surface || token.base || "";
    const dictionaryForm = token.base || token.surface || "";
    const steps = [];
    const friendlyForms = {
      "基本形": "dictionary/plain form",
      "未然形": "irrealis stem (used before negatives and related endings)",
      "連用形": "continuative stem (used before polite and past endings)",
      "仮定形": "conditional stem",
      "命令形": "imperative form",
      "連体形": "attributive form"
    };
    const formLabel = friendlyForms[token.conjugationForm] || token.conjugationForm || "detected verb stem";

    if (token.surface && token.surface !== dictionaryForm) {
      steps.push(`${dictionaryForm} → ${token.surface}: changed to the ${formLabel}.`);
    } else {
      steps.push(`${dictionaryForm}: the verb itself is in its ${formLabel}.`);
    }

    const componentLabels = {
      "ます": "adds politeness",
      "ない": "adds negation",
      "たい": "adds desire (‘want to’)",
      "た": "marks past/completed action",
      "だ": "marks past/completed action after a voiced sound",
      "いる": "adds a continuing or resulting state",
      "て": "connects the verb to following grammar (て-form)",
      "で": "connects the verb to following grammar (で-form)",
      "ば": "adds a conditional meaning (‘if’)",
      "れる": "can add passive or potential meaning",
      "られる": "can add passive or potential meaning",
      "せる": "adds causative meaning (‘make/let’)",
      "させる": "adds causative meaning (‘make/let’)",
      "う": "can add volitional meaning (‘let’s/will’)",
      "よう": "can add volitional meaning (‘let’s/will’)"
    };
    for (const component of token.grammarComponents || []) {
      const label = componentLabels[component.base] || componentLabels[component.surface] ||
        `attached grammar${component.conjugationForm ? ` in ${component.conjugationForm}` : ""}`;
      steps.push(`+ ${component.surface}: ${label}.`);
    }

    if (steps.length === 1 && expression === dictionaryForm) {
      steps.push("No additional conjugation ending was detected in this caption.");
    }
    return {
      expression,
      dictionaryForm,
      summary: token.conjugationDescription || describeConjugation(expression, token.conjugationForm, token.partOfSpeech),
      type: token.conjugationType || "",
      steps
    };
  }

  async function tokenize(text) {
    const tokenizer = await init();
    return mapTokens(text, tokenizer.tokenize(text));
  }

  return { init, tokenize, mapTokens, isVocabularyToken, katakanaToHiragana, describeConjugation, analyzeConjugation, conjugationBreakdown };
});
