// Picks the provider chosen in Settings.
import { explainWithGemini, listGeminiModels, testGemini } from './gemini.js';
import { explainWithOllama, listOllamaModels, testOllama } from './ollama.js';
import { looksEnglish, normalizeResult } from './prompt.js';
import { langCode } from './settings.js';

// opts: { signal, onProgress(rawTextSoFar) } — progress is streamed by Ollama only (Gemini is fast).
export async function explain(text, context, settings, opts = {}) {
  const data = settings.provider === 'gemini'
    ? await explainWithGemini(text, context, settings)
    : await explainWithOllama(text, context, settings, opts);
  const result = normalizeResult(data, text);
  // English text → translated into the user's language; anything else → into English.
  result.translationLangCode = looksEnglish(text) ? langCode(settings.targetLanguage) : 'en-US';
  return result;
}

export function testProvider(settings) {
  return settings.provider === 'gemini' ? testGemini(settings) : testOllama(settings);
}

export function listModels(settings) {
  return settings.provider === 'gemini' ? listGeminiModels(settings.apiKey) : listOllamaModels(settings.ollamaUrl);
}
