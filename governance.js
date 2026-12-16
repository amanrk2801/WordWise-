// AI Governance Gateway, V1 (monitoring only). Optional, off until a gateway URL + key are set in Settings.
//
// The extension still calls Gemini / Ollama directly. Around each call:
//   1. govCheck()  -> POST /v1/quota/check  (blocks the lookup when the budget / rate limit is used up)
//   2. govReport() -> POST /v1/usage/report (tokens, latency, status → usage & cost dashboard)
// Only counts and the user's email are sent, never the selected text or the answer.
// If the gateway can't be reached the lookup still works (fail open).
import { WordWiseError } from './settings.js';

const APP_USER = 'wordwise'; // used when no email is set
const trimUrl = (url) => String(url || '').trim().replace(/\/+$/, '');

export const govEnabled = (s) => Boolean(s?.govUrl && s?.govKey);

function headers(s) {
  const email = String(s.userEmail || '').trim().toLowerCase();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${s.govKey}`,
    'X-Gov-User': email || APP_USER,
    ...(email.includes('@') ? { 'X-Gov-User-Email': email } : {}),
  };
}

// Settings shows this, so you can see whether tracking really ran (and why not).
function remember(ok, message) {
  globalThis.chrome?.storage?.local.set({ govLast: { ok, message, at: Date.now() } }).catch(() => {});
}

/** Throws WordWiseError when the gateway says no. Gateway down → allowed. */
export async function govCheck(s, model) {
  if (!govEnabled(s)) return;
  let res;
  try {
    const r = await fetch(`${trimUrl(s.govUrl)}/v1/quota/check`, {
      method: 'POST', headers: headers(s), body: JSON.stringify({ model }), signal: AbortSignal.timeout(8000),
    });
    if (r.status === 401) throw new WordWiseError('The AI Governance key was rejected. Check it in Settings.', true);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    res = await r.json();
  } catch (err) {
    remember(false, `Quota check failed: ${err.message || err}`);
    if (err instanceof WordWiseError) throw err;
    console.warn('WordWise: governance check skipped (gateway unreachable):', err);
    return;
  }
  if (!res.allowed) {
    const wait = res.retry_after_seconds ? ` Try again in ${res.retry_after_seconds} s.` : '';
    const reason = String(res.reason || res.code || 'quota used up').replace(/\.+$/, '');
    remember(false, `Blocked ${model}: ${reason}`);
    throw new WordWiseError(`Blocked by AI Governance: ${reason}.${wait}`, false, 'QUOTA');
  }
  for (const w of res.warnings || []) console.warn('WordWise governance:', w);
}

/** Tells the gateway what one call used. Never throws. */
export async function govReport(s, { model, provider, promptTokens = 0, completionTokens = 0, cachedTokens = 0,
  latencyMs, error, feature }) {
  if (!govEnabled(s)) return;
  try {
    const r = await fetch(`${trimUrl(s.govUrl)}/v1/usage/report`, {
      method: 'POST',
      headers: headers(s),
      body: JSON.stringify({
        model,
        provider,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        cached_tokens: cachedTokens,
        latency_ms: latencyMs,
        status: error ? 'error' : 'success',
        error_message: error ? String(error.message || error).slice(0, 500) : null,
        request_id: `wordwise_${crypto.randomUUID().replace(/-/g, '')}`,
        metadata: { app: 'wordwise', feature: feature || 'explain' },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      const detail = (await r.text().catch(() => '')).slice(0, 200);
      console.warn('WordWise: governance report failed, HTTP', r.status, detail);
      remember(false, `Usage report rejected (HTTP ${r.status}) ${detail}`);
    } else {
      remember(true, `Reported ${model}: ${promptTokens + completionTokens} tokens${error ? ' (call failed)' : ''}`);
    }
  } catch (err) {
    console.warn('WordWise: governance report failed:', err);
    remember(false, `Usage report failed: ${err.message || err}`);
  }
}

/** Settings → "Test gateway": who the key belongs to. */
export async function govWhoAmI(s) {
  if (!govEnabled(s)) throw new WordWiseError('Enter the gateway URL and key first.', true);
  let r;
  try {
    r = await fetch(`${trimUrl(s.govUrl)}/v1/me`, { headers: headers(s), signal: AbortSignal.timeout(8000) });
  } catch {
    throw new WordWiseError(`Can't reach the AI Governance gateway at ${trimUrl(s.govUrl)}.`, true);
  }
  if (r.status === 401) throw new WordWiseError('The AI Governance key was rejected.', true);
  if (!r.ok) throw new WordWiseError(`AI Governance gateway error (HTTP ${r.status}).`, true);
  const me = await r.json();
  return { organization: me.organization?.name, application: me.project?.name };
}
