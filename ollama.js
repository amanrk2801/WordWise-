// Ollama (local, free) provider. https://ollama.com
import { DEFAULT_SETTINGS, WordWiseError } from './settings.js';
import { buildMessages, JSON_SCHEMA, looksEnglish, parseJson } from './prompt.js';
import { govCheck, govReport } from './governance.js';

const trimUrl = (url) => String(url || '').trim().replace(/\/+$/, '');
const IDLE_TIMEOUT_MS = 240000; // give up if Ollama sends nothing for 4 minutes

function unreachable(url) {
  return new WordWiseError(
    `Can't reach Ollama at ${trimUrl(url)}. Make sure Ollama is installed and running (open the Ollama app), then try again.`,
    true, 'OLLAMA_DOWN',
  );
}

function httpError(status, msg) {
  if (status === 403) {
    return new WordWiseError(
      'Ollama blocked the request from this extension. In Settings, follow the "Blocked?" step (set OLLAMA_ORIGINS) and restart Ollama.',
      true, 'OLLAMA_FORBIDDEN',
    );
  }
  if (status === 404 || /not found/i.test(msg)) return new WordWiseError(msg || 'Model not found in Ollama.', true, 'MODEL_NOT_FOUND');
  return new WordWiseError(`Ollama error: ${msg || `HTTP ${status}`}`);
}

// Installed chat models, best for this job first.
export async function listOllamaModels(url) {
  let res;
  try {
    res = await fetch(`${trimUrl(url)}/api/tags`, { signal: AbortSignal.timeout(15000) });
  } catch {
    throw unreachable(url);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw httpError(res.status, String(body?.error || ''));
  const names = (body.models || [])
    // Embedding-only models (e.g. nomic-embed-text) can't chat.
    .filter((m) => (Array.isArray(m.capabilities) ? m.capabilities.includes('completion') : !/embed/i.test(m.name || '')))
    .map((m) => m.name || m.model)
    .filter(Boolean);
  // Prefer the recommended model, then small, fast chat models (big ones are very slow on a CPU).
  const size = (n) => Number((n.match(/:(\d+(?:\.\d+)?)b/i) || [])[1] || 7);
  const score = (n) => (n === DEFAULT_SETTINGS.ollamaModel ? 1000 : 0)
    + (/^(qwen|gemma|llama|mistral|phi)/i.test(n) ? 100 : 0)
    - size(n);
  return names.sort((a, b) => score(b) - score(a));
}

/**
 * Streams the answer. `onProgress(textSoFar)` is called as tokens arrive, which also keeps
 * Chrome from stopping the service worker during slow (CPU-only) generations.
 */
export async function callOllama({ gov, feature, ...args }) {
  // AI Governance: check before, report tokens after (local models cost 0, but calls and tokens are counted).
  await govCheck(gov, args.model);
  const started = Date.now();
  const report = (extra) => govReport(gov, {
    model: args.model, provider: 'ollama', feature, latencyMs: Date.now() - started, ...extra,
  });
  try {
    const { out, usage } = await streamOllama(args);
    report({ promptTokens: usage.prompt_eval_count || 0, completionTokens: usage.eval_count || 0 });
    return out;
  } catch (err) {
    if (err?.code !== 'CANCELLED') report({ error: err }); // popup closed → not a real call
    throw err;
  }
}

async function streamOllama({ url, model, system, user, schema, signal, onProgress }) {
  const ctrl = new AbortController();
  let idleTimer;
  let timedOut = false;
  const resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { timedOut = true; ctrl.abort(); }, IDLE_TIMEOUT_MS);
  };
  signal?.addEventListener('abort', () => ctrl.abort(), { once: true });

  const messages = [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: user }];
  const body = {
    model,
    messages,
    ...(schema ? { format: schema } : {}),
    stream: true,
    think: false, // "thinking" models (gemma4, qwen3…) are far slower and don't need it for this
    keep_alive: '30m', // keep the model in memory so the next lookup is fast
    options: { temperature: 0.4, num_ctx: 4096 },
  };

  const post = (b) => fetch(`${trimUrl(url)}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(b),
    signal: ctrl.signal,
  });

  let out = '';
  let usage = {}; // the last chunk ("done": true) carries prompt_eval_count / eval_count
  resetIdle();
  try {
    let res = await post(body);
    if (!res.ok) {
      let msg = String((await res.json().catch(() => ({})))?.error || '');
      // Older/non-thinking models may reject the `think` flag — retry without it.
      if (res.status === 400 && /think/i.test(msg)) {
        delete body.think;
        res = await post(body);
        msg = res.ok ? '' : String((await res.json().catch(() => ({})))?.error || '');
      }
      if (!res.ok) throw httpError(res.status, msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      resetIdle();
      buf += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const chunk = JSON.parse(line);
        if (chunk.error) throw httpError(0, chunk.error);
        if (chunk.done) usage = chunk;
        if (chunk.message?.content) {
          out += chunk.message.content;
          onProgress?.(out);
        }
      }
    }
  } catch (err) {
    if (err instanceof WordWiseError) throw err;
    if (signal?.aborted) throw new WordWiseError('Cancelled.', false, 'CANCELLED');
    if (timedOut) {
      throw new WordWiseError('Ollama stopped responding. Your computer may be too slow for this model — pick a smaller one in Settings (e.g. qwen2.5:1.5b).', true);
    }
    throw unreachable(url);
  } finally {
    clearTimeout(idleTimer);
  }

  if (!out) throw new WordWiseError('Ollama returned an empty answer. Please try again.');
  return { out, usage };
}

export async function explainWithOllama(text, context, settings, opts = {}) {
  // Small local models struggle to "teach the English word" for Hindi (etc.) input in one go.
  // So: 1) translate to English (short + fast), 2) explain that English word as usual.
  if (!looksEnglish(text)) {
    const english = await translateToEnglish(text, settings, opts);
    if (english && looksEnglish(english)) {
      const data = await explainEnglish(english, '', settings, opts);
      // Translation line = the English meaning of what the user selected.
      return { ...data, sourceLanguage: settings.targetLanguage, translation: english, translationLangCode: 'en-US' };
    }
  }
  return explainEnglish(text, context, settings, opts);
}

async function translateToEnglish(text, settings, { signal }) {
  const raw = await withModelFallback(settings, (model) => callOllama({
    url: settings.ollamaUrl,
    model,
    user: `Translate this ${settings.targetLanguage} text into natural English. Reply with ONLY the English translation, nothing else.\n\n${text}`,
    signal,
    gov: settings,
    feature: 'translate',
  })).catch((err) => { if (err?.code === 'CANCELLED') throw err; return ''; });
  return raw.trim().replace(/^["'“]+|["'”.]+$/g, '').split('\n')[0].trim();
}

async function explainEnglish(text, context, settings, { signal, onProgress }) {
  const { system, user } = buildMessages(text, context, settings.targetLanguage);
  const raw = await withModelFallback(settings, (model) => callOllama({
    url: settings.ollamaUrl, model, system, user, schema: JSON_SCHEMA, signal, onProgress,
    gov: settings, feature: 'explain',
  }));
  const data = parseJson(raw);
  if (!data) throw new WordWiseError('The local model sent an unexpected response. Try again, or pick a bigger model in Settings.');
  return data;
}

// Runs `request(model)`; if the chosen model isn't installed, switches to an installed one.
async function withModelFallback(settings, request) {
  let raw;
  try {
    raw = await request(settings.ollamaModel);
  } catch (err) {
    if (err?.code !== 'MODEL_NOT_FOUND') throw err;
    // Selected model isn't installed → use an installed one if there is any.
    const installed = await listOllamaModels(settings.ollamaUrl).catch(() => []);
    if (!installed.length) {
      throw new WordWiseError(
        `No model is installed in Ollama yet. Open a terminal and run:  ollama pull ${settings.ollamaModel}`,
        true, 'NO_MODELS',
      );
    }
    settings.ollamaModel = installed[0];
    raw = await request(installed[0]);
    await chrome.storage.local.set({ ollamaModel: installed[0] });
  }
  return raw;
}

export async function testOllama(settings) {
  const models = await listOllamaModels(settings.ollamaUrl);
  if (!models.length) {
    throw new WordWiseError(`Ollama is running, but no model is installed. Open a terminal and run:  ollama pull ${settings.ollamaModel}`, true, 'NO_MODELS');
  }
  const model = models.includes(settings.ollamaModel) ? settings.ollamaModel : models[0];
  await callOllama({ url: settings.ollamaUrl, model, user: 'Reply with the single word OK.', gov: settings, feature: 'test' });
  return { models, model };
}
