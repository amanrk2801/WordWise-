// Prompt + response schema shared by every AI provider.
// The popup shows: Pronunciation, Translation, Meaning, Word forms, Similar words, Example sentences, Common usage.

const STR = { type: 'STRING' };

// Gemini uses an OpenAPI-style schema with upper-case types.
// Field order matters for streaming: the translation is written first, so it shows up first.
export const GEMINI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    kind: { type: 'STRING', enum: ['word', 'phrase', 'sentence'] },
    headword: STR,
    pronunciation: STR,
    translation: STR,
    meaning: STR,
    meaningTranslated: STR,
    wordForms: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          word: STR,
          type: { type: 'STRING', enum: ['verb', 'past tense', 'noun', 'plural noun', 'adjective', 'adverb', 'other'] },
          translation: STR,
        },
        required: ['word', 'type', 'translation'],
      },
    },
    synonyms: { type: 'ARRAY', items: STR },
    examples: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { sentence: STR, translation: STR },
        required: ['sentence', 'translation'],
      },
    },
    usage: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { area: STR, note: STR },
        required: ['area', 'note'],
      },
    },
  },
  required: ['kind', 'headword', 'pronunciation', 'translation', 'meaning', 'meaningTranslated', 'wordForms', 'synonyms', 'examples', 'usage'],
};

// Ollama uses standard JSON Schema (lower-case types).
function toJsonSchema(s) {
  const out = { ...s, type: s.type.toLowerCase() };
  if (s.properties) {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toJsonSchema(v)]));
  }
  if (s.items) out.items = toJsonSchema(s.items);
  return out;
}
export const JSON_SCHEMA = toJsonSchema(GEMINI_SCHEMA);

// Detect the direction in code — small local models often get this wrong on their own.
export function looksEnglish(text) {
  const letters = String(text).match(/\p{L}/gu) || [];
  const latin = letters.filter((c) => /[a-z]/i.test(c)).length;
  return !letters.length || latin / letters.length > 0.6;
}

// The fixed instructions go in `system` and come FIRST; only the short `user` part changes.
export function buildMessages(text, context, lang) {
  const direction = looksEnglish(text)
    ? `The text is English. Translate it into ${lang}.`
    : `The text is NOT English (probably ${lang}). Translate it into English. headword MUST be the English word/phrase, and all examples must use that English word.`;
  return {
    system: systemPrompt(lang),
    user: `Selected text:\n"""${text}"""\n${direction}\n${context
      ? `It appears in this sentence (use it to pick the right meaning):\n"""${context}"""`
      : ''}`.trim(),
  };
}

function systemPrompt(lang) {
  // Kept short on purpose: slow CPUs re-read this on every lookup.
  return `You are an English tutor for a ${lang} speaker. Explain the selected text as JSON.
If the text is English, translate into ${lang}; otherwise translate into English and teach the English word. Write ${lang} in native script. Use simple English.
- kind: word | phrase | sentence
- headword: the English word/phrase taught (sentence: the sentence)
- pronunciation: IPA of headword ("" for a sentence)
- translation: natural, accurate translation
- meaning: in ENGLISH, one short sentence using only very common words; meaningTranslated: the same meaning in ${lang}
- wordForms: 2-5 real words of the same family, including headword and its base form, e.g. decide (verb), decision (noun), decisions (plural noun), each with a short ${lang} translation ([] for a sentence)
- synonyms: up to 6 similar English words ([] for a sentence)
- examples: 4 short everyday English sentences using it (3 for a sentence), each with ${lang} translation; show different common uses (daily life, work, business, sports...)
- usage: in ENGLISH, 2-3 areas where it is commonly used; area: 1-2 words (e.g. Business), note: 2-4 words on what it means there (e.g. company deals) ([] for a sentence)`;
}

// Small local models sometimes skip fields — make the result safe to render.
export function normalizeResult(d, text) {
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  d = d && typeof d === 'object' ? d : {};
  // Drops empty and duplicate items (small models sometimes repeat themselves).
  const seen = new Set();
  const examples = (Array.isArray(d.examples) ? d.examples : [])
    .filter((x) => x && typeof x === 'object' && str(x.sentence))
    .map((x) => ({ sentence: str(x.sentence), translation: str(x.translation) }))
    .filter((x) => !seen.has(x.sentence.toLowerCase()) && seen.add(x.sentence.toLowerCase()))
    .slice(0, 5);
  const kind = ['word', 'phrase', 'sentence'].includes(d.kind) ? d.kind : (text.trim().includes(' ') ? 'phrase' : 'word');
  const isSentence = kind === 'sentence'; // pronunciation, word forms and usage only make sense for words/phrases
  // Objects with a non-empty, unique `key`, reduced to trimmed string `fields`.
  const list = (items, key, fields, max) => {
    const used = new Set();
    return (!isSentence && Array.isArray(items) ? items : [])
      .filter((x) => x && typeof x === 'object' && str(x[key]))
      .map((x) => Object.fromEntries(fields.map((f) => [f, str(x[f])])))
      .filter((x) => !used.has(x[key].toLowerCase()) && used.add(x[key].toLowerCase()))
      .slice(0, max);
  };
  // Models write IPA as /x/, [x] or x — always show /x/.
  const ipa = isSentence ? '' : str(d.pronunciation).replace(/^[/[\s]+|[/\]\s]+$/g, '');
  return {
    kind,
    headword: str(d.headword) || text,
    pronunciation: ipa ? `/${ipa}/` : '',
    sourceLanguage: str(d.sourceLanguage), // set by code for non-English input (ollama.js)
    translation: str(d.translation),
    translationLangCode: str(d.translationLangCode),
    meaning: str(d.meaning),
    meaningTranslated: str(d.meaningTranslated),
    wordForms: list(d.wordForms, 'word', ['word', 'type', 'translation'], 6),
    synonyms: [...new Set((Array.isArray(d.synonyms) ? d.synonyms : []).map(str).filter(Boolean))].slice(0, 8),
    examples,
    usage: list(d.usage, 'area', ['area', 'note'], 4),
  };
}

// Parse JSON that is still being streamed, e.g. '{"kind":"word","translation":"अनि'
// → { kind: 'word', translation: 'अनि' }. Returns null if nothing usable yet.
export function parsePartialJson(s) {
  const start = s.indexOf('{');
  if (start < 0) return null;
  s = s.slice(start);
  const closers = (str) => {
    const stack = [];
    let inStr = false;
    let esc = false;
    for (const ch of str) {
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === '{') stack.push('}');
      else if (ch === '[') stack.push(']');
      else if (ch === '}' || ch === ']') stack.pop();
    }
    return (inStr ? (esc ? '\\"' : '"') : '') + stack.reverse().join('');
  };
  let end = s.length;
  for (let tries = 0; end > 0 && tries < 60; tries++) {
    const cut = s.slice(0, end).replace(/[\s,:]+$/, '');
    try { return JSON.parse(cut + closers(cut)); } catch { /* back off */ }
    end = Math.max(s.lastIndexOf(',', end - 1), s.lastIndexOf('[', end - 1) + 1, s.lastIndexOf('{', end - 1) + 1);
  }
  return null;
}

export function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    // Some models wrap JSON in ```fences``` or add text around it.
    const m = String(raw).match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]); } catch { /* fall through */ }
    }
    return null;
  }
}
