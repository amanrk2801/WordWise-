import { DEFAULT_SETTINGS, LANGUAGES, getSettings } from '../settings.js';
import { govWhoAmI } from '../governance.js';

const $ = (id) => document.getElementById(id);

function setStatus(text, kind = '') {
  $('status').textContent = text;
  $('status').className = kind;
}

const provider = () => document.querySelector('input[name=provider]:checked')?.value || DEFAULT_SETTINGS.provider;

function readForm() {
  return {
    provider: provider(),
    targetLanguage: $('targetLanguage').value,
    apiKey: $('apiKey').value.trim(),
    model: $('model').value.trim() || DEFAULT_SETTINGS.model,
    ollamaUrl: $('ollamaUrl').value.trim().replace(/\/+$/, '') || DEFAULT_SETTINGS.ollamaUrl,
    ollamaModel: $('ollamaModel').value.trim() || DEFAULT_SETTINGS.ollamaModel,
    govUrl: $('govUrl').value.trim().replace(/\/+$/, ''),
    govKey: $('govKey').value.trim(),
    userEmail: $('userEmail').value.trim().toLowerCase(),
  };
}

function setGovStatus(text, kind = '') {
  $('govStatus').textContent = text;
  $('govStatus').className = kind;
}

// What the background worker's last quota check / usage report did (written by governance.js).
function showGovLast(last) {
  if (!last) return;
  $('govLast').textContent = `Last report (${new Date(last.at).toLocaleTimeString()}): ${last.ok ? '✓' : '✗'} ${last.message}`;
  $('govLast').className = `hint ${last.ok ? 'ok' : 'err'}`;
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.govLast) showGovLast(changes.govLast.newValue);
});

// localhost is allowed by the manifest; any other gateway address needs the user's OK once.
async function ensureGovPermission(s) {
  if (!s.govUrl) return true;
  let url;
  try { url = new URL(s.govUrl); } catch { setGovStatus('The gateway URL is not a valid URL.', 'err'); return false; }
  if (['localhost', '127.0.0.1'].includes(url.hostname)) return true;
  const origins = [`${url.origin}/*`];
  if (await chrome.permissions.contains({ origins })) return true;
  const granted = await chrome.permissions.request({ origins }).catch(() => false);
  if (!granted) setGovStatus('WordWise needs permission to reach the gateway.', 'err');
  return granted;
}

function showProviderBox() {
  const p = provider();
  $('ollamaBox').hidden = p !== 'ollama';
  $('geminiBox').hidden = p !== 'gemini';
  setStatus('');
}

// Only Ollama on this computer is supported (that's all the extension has permission to reach).
async function ensureHostPermission(s) {
  if (s.provider !== 'ollama') return true;
  let url;
  try { url = new URL(s.ollamaUrl); } catch { setStatus('The Ollama address is not a valid URL.', 'err'); return false; }
  if (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)) return true;
  setStatus('Ollama must run on this computer: use http://localhost:<port> or http://127.0.0.1:<port>.', 'err');
  return false;
}

// Fill model suggestions with what's really available (installed Ollama models / Gemini models for this key).
function showModels(s, models) {
  if (!models?.length) return;
  if (s.provider === 'gemini') {
    $('geminiModels').replaceChildren(...models.map((id) => new Option(id, id)));
    $('geminiHint').textContent = `Your key can use ${models.length} Gemini 3+ models. Recommended: ${models[0]}`;
  } else {
    $('ollamaModels').replaceChildren(...models.map((id) => new Option(id, id)));
    $('ollamaHint').textContent = `Installed models: ${models.join(', ')}`;
  }
}

async function loadModels(s) {
  if (s.provider === 'gemini' && !s.apiKey) return;
  const res = await chrome.runtime.sendMessage({ type: 'WORDWISE_LIST_MODELS', settings: s }).catch(() => null);
  if (res?.ok) showModels(s, res.models);
}

async function init() {
  for (const lang of LANGUAGES) $('targetLanguage').append(new Option(lang, lang));
  const s = await getSettings();
  document.querySelector(`input[name=provider][value=${s.provider}]`).checked = true;
  $('targetLanguage').value = s.targetLanguage;
  $('apiKey').value = s.apiKey;
  $('model').value = s.model;
  $('ollamaUrl').value = s.ollamaUrl;
  $('ollamaModel').value = s.ollamaModel;
  $('govUrl').value = s.govUrl;
  $('govKey').value = s.govKey;
  $('userEmail').value = s.userEmail;
  showGovLast((await chrome.storage.local.get('govLast')).govLast);
  showProviderBox();
  loadModels(s);
}

for (const radio of document.querySelectorAll('input[name=provider]')) {
  radio.addEventListener('change', () => {
    showProviderBox();
    loadModels(readForm());
  });
}

for (const btn of document.querySelectorAll('.copy')) {
  btn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(btn.dataset.copy);
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  });
}

for (const [btnId, inputId] of [['toggleKey', 'apiKey'], ['toggleGovKey', 'govKey']]) {
  $(btnId).addEventListener('click', () => {
    const input = $(inputId);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $(btnId).textContent = show ? 'Hide' : 'Show';
  });
}

$('govTest').addEventListener('click', async () => {
  const s = readForm();
  if (!(await ensureGovPermission(s))) return;
  setGovStatus('Testing…');
  // Called right here (the settings page has the same host access) so it never depends on the background worker.
  let res;
  try {
    res = await govWhoAmI(s);
  } catch (err) {
    setGovStatus(err?.message || 'Test failed.', 'err');
    return;
  }
  await chrome.storage.local.set({ govUrl: s.govUrl, govKey: s.govKey, userEmail: s.userEmail });
  setGovStatus(`Connected: ${res.organization || '?'} · ${res.application || '?'}. Saved ✓`, 'ok');
});

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const s = readForm();
  if (!(await ensureGovPermission(s))) return;
  if (!(await ensureHostPermission(s))) return;
  await chrome.storage.local.set(s);
  setStatus('Saved ✓', 'ok');
});

$('test').addEventListener('click', async () => {
  const s = readForm();
  if (!(await ensureHostPermission(s))) return;
  setStatus(s.provider === 'ollama' ? 'Testing… (the first run loads the model, it can take ~30 s)' : 'Testing…');
  const res = await chrome.runtime.sendMessage({ type: 'WORDWISE_TEST', settings: s })
    .catch((err) => ({ ok: false, error: err.message }));
  if (!res?.ok) {
    setStatus(res?.error || 'Test failed.', 'err');
    return;
  }
  showModels(s, res.models);
  if (s.provider === 'gemini') { s.model = res.model; $('model').value = res.model; }
  else { s.ollamaModel = res.model; $('ollamaModel').value = res.model; }
  await chrome.storage.local.set(s);
  setStatus(`It works with ${res.model}! Settings saved ✓`, 'ok');
});

init();
