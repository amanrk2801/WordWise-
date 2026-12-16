// Gemini (Google cloud) provider.
import { WordWiseError } from './settings.js';
import { buildMessages, GEMINI_SCHEMA, parseJson } from './prompt.js';
import { govCheck, govReport } from './governance.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

function friendlyHttpError(status, message = '') {
  const m = message.toLowerCase();
  if (status === 400 && m.includes('api key')) return new WordWiseError('Your Gemini API key is not valid. Please check it in Settings.', true);
  if (status === 401 || status === 403) return new WordWiseError('Gemini rejected the API key (permission denied). Please check it in Settings.', true);
  if (status === 404) return new WordWiseError('The selected Gemini model was not found or is retired. Pick another model in Settings.', true, 'MODEL_NOT_FOUND');
  if (status === 429) return new WordWiseError('Gemini rate limit or free quota reached. Wait a minute, or switch to Local (Ollama) in Settings.', true);
  if (status >= 500) return new WordWiseError('Gemini is busy right now. Please try again in a moment.');
  return new WordWiseError(message || `Gemini request failed (HTTP ${status}).`);
}

// Gemini 3+ text models this key can use, best first (so retired IDs never break the extension).
export async function listGeminiModels(apiKey) {
  if (!apiKey) throw new WordWiseError('Add your Gemini API key in Settings.', true);
  let res;
  try {
    res = await fetch(`${API_BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': apiKey } });
  } catch {
    throw new WordWiseError('Network error: could not reach Gemini. Check your internet connection.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw friendlyHttpError(res.status, body?.error?.message);
  return (body.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => /^gemini-(\d+)/.test(id) && Number(id.match(/^gemini-(\d+)/)[1]) >= 3)
    .filter((id) => !/(image|tts|audio|live|embedding|computer-use|robotics)/.test(id))
    .sort((a, b) => modelScore(b) - modelScore(a));
}

// Prefer: newest version, Flash (fast + cheap), stable over preview.
function modelScore(id) {
  const v = Number((id.match(/^gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  let score = v * 100;
  if (/-flash(?!-lite)/.test(id)) score += 30;
  else if (/flash-lite/.test(id)) score += 20;
  if (!/(preview|exp)/.test(id)) score += 10;
  return score;
}

// `gov` = settings (for the AI Governance check/report), `feature` = what the call is for (shown in the dashboard).
export async function callGemini({ apiKey, model, system, prompt, schema, gov, feature }) {
  if (!apiKey) throw new WordWiseError('Add your Gemini API key in Settings, or switch to Local (Ollama).', true);
  await govCheck(gov, model);
  const started = Date.now();
  const report = (extra) => govReport(gov, { model, provider: 'gemini', feature, latencyMs: Date.now() - started, ...extra });
  try {
    const { out, usage } = await generate({ apiKey, model, system, prompt, schema });
    report({
      promptTokens: usage.promptTokenCount || 0,
      // Gemini 3 "thinking" tokens are billed as output.
      completionTokens: (usage.candidatesTokenCount || 0) + (usage.thoughtsTokenCount || 0),
      cachedTokens: usage.cachedContentTokenCount || 0,
    });
    return out;
  } catch (err) {
    report({ error: err });
    throw err;
  }
}

async function generate({ apiKey, model, system, prompt, schema }) {

  const generationConfig = { temperature: 0.4 };
  if (schema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = schema;
  }
  // Gemini 3 models "think" before answering; a dictionary lookup only needs a little, which keeps it fast.
  if (/^gemini-3/.test(model)) generationConfig.thinkingConfig = { thinkingLevel: 'low' };

  let res;
  try {
    res = await fetch(`${API_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig,
      }),
    });
  } catch {
    throw new WordWiseError('Network error: could not reach Gemini. Check your internet connection.');
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw friendlyHttpError(res.status, body?.error?.message);

  const candidate = body?.candidates?.[0];
  const out = candidate?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!out) {
    const reason = candidate?.finishReason || body?.promptFeedback?.blockReason || 'empty response';
    throw new WordWiseError(`Gemini returned no answer (${reason}). Try selecting different text.`);
  }
  return { out, usage: body.usageMetadata || {} };
}

export async function explainWithGemini(text, context, settings) {
  const msgs = buildMessages(text, context, settings.targetLanguage);
  const request = (model) => callGemini({
    apiKey: settings.apiKey,
    model,
    system: msgs.system,
    prompt: msgs.user,
    schema: GEMINI_SCHEMA,
    gov: settings,
    feature: 'explain',
  });

  let raw;
  try {
    raw = await request(settings.model);
  } catch (err) {
    // Model retired/renamed → switch to the best available Gemini 3+ model, remember it, retry once.
    if (err?.code !== 'MODEL_NOT_FOUND') throw err;
    const fallback = (await listGeminiModels(settings.apiKey).catch(() => []))[0];
    if (!fallback || fallback === settings.model) throw err;
    raw = await request(fallback);
    await chrome.storage.local.set({ model: fallback });
  }

  const data = parseJson(raw);
  if (!data) throw new WordWiseError('Gemini sent an unexpected response. Please try again.');
  return data;
}

export async function testGemini(settings) {
  const models = await listGeminiModels(settings.apiKey).catch((err) => {
    if (err.needsSettings) throw err;
    return [];
  });
  const model = models.length && !models.includes(settings.model) ? models[0] : settings.model;
  await callGemini({ apiKey: settings.apiKey, model, prompt: 'Reply with the single word OK.', gov: settings, feature: 'test' });
  return { models, model };
}
