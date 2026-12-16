import { explain, listModels, testProvider } from './ai.js';
import { normalizeResult, parsePartialJson } from './prompt.js';
import { DEFAULT_SETTINGS, getSettings, providerLabel, WordWiseError } from './settings.js';
const MENU_ID = 'wordwise-explain';
const HISTORY_LIMIT = 300;
const OLLAMA_RULE_ID = 1;
const cache = new Map(); // in-memory cache; cleared whenever the worker sleeps

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Explain "%s" with WordWise',
      contexts: ['selection'],
    });
  });
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID && tab?.id != null) {
    openPopupInTab(tab.id, info.frameId ?? 0, info.selectionText || '');
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'explain-selection' && tab?.id != null) openPopupInTab(tab.id, 0, '');
});

// Inject the content script only when needed (activeTab), then ask it to show the popup.
async function openPopupInTab(tabId, frameId, text) {
  const tryFrame = async (fid) => {
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [fid] }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tabId, { type: 'WORDWISE_OPEN', text }, { frameId: fid });
  };
  try {
    await tryFrame(frameId);
  } catch (err) {
    // Cross-origin iframes may be off-limits; fall back to the top frame.
    if (frameId !== 0 && text) {
      try { await tryFrame(0); return; } catch { /* fall through */ }
    }
    console.warn('WordWise cannot run on this page (e.g. chrome:// pages, Web Store, PDF viewer):', err);
  }
}

// Ollama refuses requests whose Origin is chrome-extension://… unless OLLAMA_ORIGINS is set.
// This rule rewrites the Origin header — only for requests made by THIS extension — so it works
// with zero setup. Web pages are not affected.
let ruleForUrl = null;
async function allowOllama(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return; }
  if (ruleForUrl === parsed.origin) return;
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [OLLAMA_RULE_ID],
    addRules: [{
      id: OLLAMA_RULE_ID,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{ header: 'origin', operation: 'set', value: parsed.origin }],
      },
      condition: {
        requestDomains: [parsed.hostname],
        initiatorDomains: [chrome.runtime.id],
        resourceTypes: ['xmlhttprequest', 'other'],
      },
    }],
  }).catch((e) => console.warn('WordWise: could not set Ollama header rule', e));
  ruleForUrl = parsed.origin;
}

function errorResponse(err) {
  return {
    ok: false,
    error: err?.message || 'Something went wrong.',
    needsSettings: err instanceof WordWiseError ? err.needsSettings : false,
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const reply = (promise) => {
    promise.then((res) => sendResponse({ ok: true, ...res }), (err) => sendResponse(errorResponse(err)));
    return true; // async response
  };

  switch (msg?.type) {
    case 'WORDWISE_TEST': // from the options page, with unsaved form values
      return reply(withProvider(msg.settings, () => testProvider({ ...DEFAULT_SETTINGS, ...msg.settings })));
    case 'WORDWISE_LIST_MODELS':
      return reply(withProvider(msg.settings, async () => ({ models: await listModels({ ...DEFAULT_SETTINGS, ...msg.settings }) })));
    case 'WORDWISE_OPEN_OPTIONS':
      chrome.runtime.openOptionsPage();
      return false;
    default:
      return false;
  }
});

async function withProvider(settings, fn) {
  if (settings?.provider !== 'gemini') await allowOllama(settings?.ollamaUrl || DEFAULT_SETTINGS.ollamaUrl);
  return fn();
}

// Lookups use a long-lived port so we can stream partial results (local models can be slow)
// and cancel the request when the popup is closed.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'wordwise-lookup') return;
  const ctrl = new AbortController();
  let open = true;
  const send = (msg) => { if (open) { try { port.postMessage(msg); } catch { open = false; } } };
  port.onDisconnect.addListener(() => { open = false; ctrl.abort(); });

  port.onMessage.addListener(async (msg) => {
    if (msg?.type !== 'lookup') return;
    const started = Date.now();
    const currentSettings = await getSettings();
    const via = providerLabel(currentSettings);
    // Heartbeat: shows elapsed time and keeps the service worker alive while the model reads the prompt.
    send({ type: 'status', seconds: 0, via });
    const heartbeat = setInterval(() => send({ type: 'status', seconds: Math.round((Date.now() - started) / 1000), via }), 1000);
    let lastSent = 0;
    const onProgress = (raw) => {
      if (Date.now() - lastSent < 250) return; // throttle UI updates
      lastSent = Date.now();
      const partial = parsePartialJson(raw);
      if (partial) send({ type: 'progress', data: normalizeResult(partial, msg.text), via });
    };
    try {
      const result = await handleLookup(msg.text, msg.context, { signal: ctrl.signal, onProgress, settings: currentSettings });
      send({ type: 'done', ...result });
    } catch (err) {
      if (err?.code !== 'CANCELLED') send({ type: 'error', ...errorResponse(err) });
    } finally {
      clearInterval(heartbeat);
    }
  });
});

async function handleLookup(text, context = '', { signal, onProgress, settings } = {}) {
  text = String(text || '').trim().slice(0, 600);
  if (!text) throw new WordWiseError('Please select some text first.');

  settings = settings || await getSettings();
  const key = [settings.provider, settings.model, settings.ollamaModel, settings.targetLanguage, text.toLowerCase(), context].join('|');
  if (cache.has(key)) return cache.get(key);

  const data = await withProvider(settings, () => explain(text, context, settings, { signal, onProgress }));
  const via = providerLabel(await getSettings()); // re-read: the model may have been auto-switched
  const result = { data, via };
  cache.set(key, result);
  if (cache.size > 100) cache.delete(cache.keys().next().value);

  saveToHistory(text, data, settings.targetLanguage, via).catch(() => {});
  return result;
}

async function saveToHistory(text, data, language, via = "") {
  const { history = [] } = await chrome.storage.local.get('history');
  const entry = {
    text,
    headword: data.headword || text,
    kind: data.kind,
    pronunciation: data.pronunciation || '',
    meaning: data.meaning || '',
    meaningTranslated: data.meaningTranslated || '',
    translation: data.translation || '',
    example: data.examples?.[0]?.sentence || '',
    language,
    via,
    ts: Date.now(),
  };
  const filtered = history.filter((h) => h.text.toLowerCase() !== text.toLowerCase());
  await chrome.storage.local.set({ history: [entry, ...filtered].slice(0, HISTORY_LIMIT) });
}
