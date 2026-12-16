// WordWise in-page popup. Injected on demand by background.js.
// Also loaded by popup/popup.html, where the card is shown inside the toolbar popup ("inline").
// Wrapped in an IIFE so repeated injections don't redeclare anything.
(() => {
  if (window.__wordwiseLoaded) return;
  window.__wordwiseLoaded = true;

  // Only our own toolbar popup can use inline mode, never a web page.
  const inlineMount = location.origin === new URL(chrome.runtime.getURL('')).origin
    ? document.getElementById('result') : null;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .card {
      --bg: #ffffff; --fg: #1f2330; --muted: #646b7d; --line: #e7e9f0; --soft: #f5f6fa;
      --accent: #5b5bd6; --accent-soft: #ececff; --green: #1a7f4b; --green-soft: #e3f6ec;
      --red: #b4232c; --red-soft: #fde8ea; --amber-soft: #fff6dc; --amber: #8a6100;
      font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", sans-serif;
      color: var(--fg); background: var(--bg);
      width: 380px; max-height: min(72vh, 600px); overflow: auto;
      border: 1px solid var(--line); border-radius: 14px;
      box-shadow: 0 12px 40px rgba(20, 22, 40, .18), 0 2px 8px rgba(20, 22, 40, .08);
      animation: pop .14s ease-out;
    }
    .card.inline { width: 100%; max-height: 440px; box-shadow: none; animation: none; }
    @media (prefers-color-scheme: dark) {
      .card {
        --bg: #1d1f27; --fg: #e9eaf0; --muted: #a0a5b5; --line: #30333f; --soft: #262833;
        --accent: #9d9dff; --accent-soft: #2c2c4a; --green: #6fd39d; --green-soft: #1d3329;
        --red: #ff8f97; --red-soft: #3a2226; --amber-soft: #332a14; --amber: #f0c65c;
      }
    }
    @keyframes pop { from { opacity: 0; transform: translateY(4px) scale(.98); } }
    .head {
      position: sticky; top: 0; z-index: 1; background: var(--bg);
      display: flex; align-items: flex-start; gap: 8px; padding: 14px 14px 10px; border-bottom: 1px solid var(--line);
    }
    .title { flex: 1; min-width: 0; }
    .word { font-size: 20px; font-weight: 700; line-height: 1.25; word-break: break-word; }
    .word.long { font-size: 15px; font-weight: 600; }
    .sub { margin-top: 3px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--muted); font-size: 12.5px; }
    .badge { background: var(--accent-soft); color: var(--accent); border-radius: 999px; padding: 1px 8px; font-weight: 600; font-size: 11.5px; }
    button { font: inherit; color: inherit; cursor: pointer; }
    .icon-btn {
      flex: none; width: 30px; height: 30px; border: 1px solid var(--line); border-radius: 8px;
      background: var(--soft); display: grid; place-items: center; font-size: 14px; line-height: 1;
    }
    .icon-btn:hover { border-color: var(--accent); }
    .body { padding: 6px 14px 14px; }
    .sec { padding: 10px 0; border-bottom: 1px dashed var(--line); }
    .sec:last-child { border-bottom: 0; }
    .label { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin-bottom: 5px; display: flex; align-items: center; gap: 6px; }
    .translation { font-size: 17px; font-weight: 600; color: var(--accent); }
    .muted { color: var(--muted); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { border: 0; border-radius: 999px; padding: 3px 10px; font-size: 13px; }
    .chip.syn { background: var(--green-soft); color: var(--green); }
    .chip:hover { outline: 1.5px solid currentColor; }
    ol { margin: 0; padding-left: 20px; }
    li { margin: 0 0 8px; }
    li:last-child { margin-bottom: 0; }
    .ipa { font-size: 14px; }
    .form-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; margin-bottom: 4px; }
    .form-row:last-child { margin-bottom: 0; }
    .form-word { border: 0; background: none; padding: 0; font-weight: 600; }
    .form-word:hover { color: var(--accent); text-decoration: underline; }
    .form-type { color: var(--muted); font-size: 12px; font-style: italic; }
    .use { background: var(--amber-soft); color: var(--amber); border-radius: 10px; padding: 3px 10px; font-size: 13px; }
    .ex-tr { color: var(--muted); font-size: 13px; }
    .speak-inline { border: 0; background: none; padding: 0 0 0 4px; font-size: 12px; opacity: .65; }
    .speak-inline:hover { opacity: 1; }
    .by { margin-top: 6px; }
    .pill { display: inline-block; border-radius: 999px; padding: 1px 9px; font-size: 11.5px; font-weight: 600; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; margin-right: 6px; }
    .pill.local { background: var(--green-soft); color: var(--green); }
    .pill.cloud { background: var(--accent-soft); color: var(--accent); }
    .foot { display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; border-top: 1px solid var(--line); font-size: 12px; color: var(--muted); }
    .link { border: 0; background: none; color: var(--accent); padding: 0; font-size: 12px; }
    .link:hover { text-decoration: underline; }
    .loading { padding: 22px 14px 26px; }
    .bar { height: 10px; border-radius: 6px; background: linear-gradient(90deg, var(--soft), var(--line), var(--soft)); background-size: 200% 100%; animation: shimmer 1.1s infinite linear; margin: 10px 0; }
    @keyframes shimmer { to { background-position: -200% 0; } }
    .writing { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: blink 1s infinite; }
    @keyframes blink { 50% { opacity: .2; } }
    .error { padding: 16px 14px; }
    .error p { margin: 0 0 12px; }
    .btn { border: 0; border-radius: 8px; padding: 7px 12px; background: var(--accent); color: #fff; font-weight: 600; margin-right: 6px; }
    .btn.ghost { background: var(--soft); color: var(--fg); border: 1px solid var(--line); }
  `;

  let host = null;
  let root = null;
  let card = null;
  let anchorRect = null;
  let stack = []; // [{ text, context, data }] — lets the user click a synonym and go back
  let requestId = 0;
  let activePort = null; // port of the lookup in progress
  let streaming = false; // partial results are being shown

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'WORDWISE_OPEN') open(msg.text);
  });

  if (inlineMount) {
    window.wordwise = {
      search(text) { stack = []; ensureUI(); lookup(text, ''); },
      close() { if (host) close(); },
    };
  }

  function open(textFromMenu) {
    const sel = window.getSelection();
    let text = String(sel?.toString() || textFromMenu || '').replace(/\s+/g, ' ').trim();
    if (!text) text = String(textFromMenu || '').trim();
    if (!text) return;

    let context = '';
    anchorRect = null;
    if (sel && sel.rangeCount) {
      const range = sel.getRangeAt(0);
      let r = range.getBoundingClientRect();
      if (!r.width && !r.height && document.activeElement) r = document.activeElement.getBoundingClientRect();
      if (r.width || r.height) {
        anchorRect = { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left + scrollX, width: r.width };
      }
      context = getContext(range, text);
    }

    stack = [];
    ensureUI();
    lookup(text, context);
  }

  // Find the sentence around the selection so Gemini can explain the word in context.
  function getContext(range, text) {
    try {
      let node = range.commonAncestorContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const block = node?.closest?.('p, li, td, th, blockquote, dd, figcaption, h1, h2, h3, h4, h5, h6, article, section, div') || node;
      const full = String(block?.textContent || '').replace(/\s+/g, ' ').trim();
      if (!full || full.length <= text.length) return '';
      const idx = full.indexOf(text);
      if (idx < 0) return full.slice(0, 300);
      const start = Math.max(full.lastIndexOf('. ', idx), full.lastIndexOf('? ', idx), full.lastIndexOf('! ', idx)) + 1;
      const after = full.slice(idx + text.length).search(/[.!?](\s|$)/);
      const end = after < 0 ? full.length : idx + text.length + after + 1;
      let sentence = full.slice(start, end).trim();
      if (sentence.length > 400) sentence = full.slice(Math.max(0, idx - 180), idx + text.length + 180).trim();
      return sentence === text ? '' : sentence;
    } catch {
      return '';
    }
  }

  // ---------- UI scaffolding ----------

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false || c === '') continue;
      node.append(c instanceof Node ? c : String(c)); // text only — never innerHTML with AI output
    }
    return node;
  }

  function ensureUI() {
    if (host?.isConnected) return;
    host = document.createElement('wordwise-popup');
    host.style.cssText = inlineMount
      ? 'all: initial; display: block;'
      : 'all: initial; position: absolute; top: 0; left: 0; z-index: 2147483647;';
    root = host.attachShadow({ mode: 'open' });
    card = el('div', { class: `card${inlineMount ? ' inline' : ''}`, role: 'dialog', 'aria-label': 'WordWise' });
    root.append(el('style', {}, CSS), card);
    if (inlineMount) {
      inlineMount.append(host);
      return;
    }
    document.documentElement.append(host);
    document.addEventListener('mousedown', onOutsideClick, true);
    document.addEventListener('keydown', onKeyDown, true);
  }

  function close() {
    requestId++;
    activePort?.disconnect();
    activePort = null;
    streaming = false;
    speechSynthesis.cancel();
    host?.remove();
    host = root = card = null;
    inlineMount?.dispatchEvent(new Event('wordwise-close'));
    document.removeEventListener('mousedown', onOutsideClick, true);
    document.removeEventListener('keydown', onKeyDown, true);
  }

  function onOutsideClick(e) {
    if (host && !e.composedPath().includes(host)) close();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') close();
  }

  function position() {
    if (!host || !card || inlineMount) return;
    const w = Math.min(380, innerWidth - 24);
    card.style.width = `${w}px`;
    const h = card.offsetHeight;
    let left;
    let top;
    if (anchorRect) {
      left = anchorRect.left + anchorRect.width / 2 - w / 2;
      const spaceBelow = innerHeight - (anchorRect.bottom - scrollY);
      const spaceAbove = anchorRect.top - scrollY;
      top = spaceBelow < h + 16 && spaceAbove > spaceBelow ? anchorRect.top - h - 10 : anchorRect.bottom + 10;
      top = Math.max(scrollY + 8, top);
    } else {
      left = scrollX + (innerWidth - w) / 2;
      top = scrollY + 80;
    }
    left = Math.max(scrollX + 12, Math.min(left, scrollX + innerWidth - w - 12));
    host.style.left = `${left}px`;
    host.style.top = `${top}px`;
  }

  function speak(text, lang) {
    if (!text || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (lang) u.lang = lang;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  const closeBtn = () => el('button', { class: 'icon-btn', title: 'Close (Esc)', 'aria-label': 'Close', onclick: close }, '✕');

  // ---------- Data flow ----------

  // Streams the answer over a port: 'status' (elapsed seconds) → 'progress' (partial data) → 'done' | 'error'.
  function lookup(text, context) {
    const myId = ++requestId;
    activePort?.disconnect(); // cancels the previous request in the background
    renderLoading(text);
    const isCurrent = () => myId === requestId && card;
    const fail = (error, needsSettings) => {
      if (isCurrent()) renderError(error || 'Something went wrong.', needsSettings, () => lookup(text, context));
    };

    let port;
    try {
      port = chrome.runtime.connect({ name: 'wordwise-lookup' });
    } catch {
      fail('WordWise was updated or reloaded. Please refresh this page and try again.');
      return;
    }
    activePort = port;
    let finished = false;

    port.onMessage.addListener((msg) => {
      if (!isCurrent()) return;
      if (msg.type === 'status' && !streaming) {
        setLoadingStatus(msg.seconds, msg.via);
      } else if (msg.type === 'progress') {
        streaming = true;
        render({ text, data: msg.data, via: msg.via }, true);
      } else if (msg.type === 'done' || msg.type === 'error') {
        finished = true;
        streaming = false;
        port.disconnect();
        if (activePort === port) activePort = null;
        if (msg.type === 'error') return fail(msg.error, msg.needsSettings);
        stack.push({ text, context, data: msg.data, via: msg.via });
        render(stack[stack.length - 1]);
      }
    });
    port.onDisconnect.addListener(() => {
      if (activePort === port) activePort = null;
      if (!finished) { streaming = false; fail('Lost connection to WordWise. If you just reloaded the extension, refresh this page.'); }
    });
    streaming = false;
    port.postMessage({ type: 'lookup', text, context });
  }

  function setLoadingStatus(seconds, via) {
    const sub = card?.querySelector('.sub');
    if (!sub) return;
    const local = via && !isGemini(via);
    sub.replaceChildren(
      via ? providerPill(via) : null,
      el('span', {}, seconds < 8
        ? 'Looking it up…'
        : `Thinking… ${seconds}s${local ? ' (local models on a CPU can take a minute — results appear as soon as they start)' : ''}`),
    );
  }

  const isGemini = (via) => /^gemini/i.test(via || '');

  // Shows who is answering: 🖥️ Ollama (local) or ☁️ Gemini API, plus the model name.
  function providerPill(via) {
    const cloud = isGemini(via);
    return el('span', {
      class: `pill ${cloud ? 'cloud' : 'local'}`,
      title: cloud ? 'Answered by Google Gemini API (cloud)' : 'Answered by Ollama running on your computer',
    }, `${cloud ? '☁️' : '🖥️'} ${via}`);
  }

  function goBack() {
    if (activePort) {
      // A lookup is still running → cancel it and show the word we came from.
      requestId++;
      activePort.disconnect();
      activePort = null;
      streaming = false;
    } else {
      stack.pop();
    }
    if (stack.length) render(stack[stack.length - 1]);
    else close();
  }

  // ---------- Views ----------

  function renderLoading(text) {
    card.replaceChildren(
      el('div', { class: 'head' },
        stack.length ? el('button', { class: 'icon-btn', title: 'Back', 'aria-label': 'Back', onclick: goBack }, '←') : null,
        el('div', { class: 'title' },
          el('div', { class: `word${text.length > 40 ? ' long' : ''}` }, text.length > 120 ? `${text.slice(0, 120)}…` : text),
          el('div', { class: 'sub' }, 'Looking it up…')),
        closeBtn()),
      el('div', { class: 'loading' },
        el('div', { class: 'bar', style: 'width: 70%' }),
        el('div', { class: 'bar', style: 'width: 92%' }),
        el('div', { class: 'bar', style: 'width: 55%' }),
        el('div', { class: 'bar', style: 'width: 80%' })),
    );
    position();
  }

  function renderError(message, needsSettings, retry) {
    card.replaceChildren(
      el('div', { class: 'head' },
        el('div', { class: 'title' }, el('div', { class: 'word long' }, 'Couldn’t look that up')),
        closeBtn()),
      el('div', { class: 'error' },
        el('p', { style: 'white-space: pre-wrap' }, message),
        needsSettings
          ? el('button', { class: 'btn', onclick: () => chrome.runtime.sendMessage({ type: 'WORDWISE_OPEN_OPTIONS' }) }, 'Open settings')
          : null,
        el('button', { class: `btn${needsSettings ? ' ghost' : ''}`, onclick: retry }, 'Try again'),
        el('button', { class: 'btn ghost', onclick: close }, 'Close')),
    );
    position();
  }

  function section(label, ...content) {
    const parts = content.flat().filter(Boolean);
    if (!parts.length) return null;
    return el('div', { class: 'sec' }, el('div', { class: 'label' }, label), ...parts);
  }

  function chips(words, cls) {
    const list = (words || []).filter(Boolean);
    if (!list.length) return null;
    return el('div', { class: 'chips' }, list.map((w) => (cls === 'form'
      ? el('span', { class: 'chip form' }, w)
      : el('button', { class: `chip ${cls}`, title: `Look up “${w}”`, onclick: () => lookup(w, '') }, w))));
  }

  // Icon for a "Common usage" area; the AI picks the area name freely.
  const USAGE_ICONS = [
    [/business|compan|corporate|market|trade/i, '🏢'], [/sport|game|football|cricket/i, '⚽'],
    [/art|collect|museum|music|film|movie|entertain/i, '🎨'], [/financ|money|bank|econom/i, '💰'],
    [/school|educat|stud|academ|learn/i, '🎓'], [/tech|comput|software|internet/i, '💻'],
    [/health|medic|hospital/i, '🏥'], [/law|legal|court/i, '⚖️'], [/scien|research/i, '🔬'],
    [/politic|government|news/i, '🏛️'], [/travel|transport/i, '✈️'], [/food|cook/i, '🍽️'],
    [/nature|environment|weather/i, '🌿'], [/work|office|job|career/i, '💼'],
    [/daily|everyday|home|family|life|conversation|social|relationship/i, '💬'],
  ];
  const usageIcon = (area) => (USAGE_ICONS.find(([re]) => re.test(area)) || [null, '📌'])[1];

  // partial = true while a local model is still writing the answer.
  function render({ text, data: d, via }, partial = false) {
    const isSentence = d.kind === 'sentence';
    const headword = d.headword || text;
    const showOriginal = !isSentence && headword.toLowerCase() !== text.toLowerCase();

    const head = el('div', { class: 'head' },
      stack.length > (partial ? 0 : 1) ? el('button', { class: 'icon-btn', title: 'Back', 'aria-label': 'Back', onclick: goBack }, '←') : null,
      el('div', { class: 'title' },
        el('div', { class: `word${headword.length > 40 ? ' long' : ''}` }, headword),
        d.pronunciation ? el('div', { class: 'sub ipa' }, d.pronunciation) : null,
        showOriginal
          ? el('div', { class: 'sub' }, `from “${text}”${d.sourceLanguage ? ` (${d.sourceLanguage})` : ''}`)
          : null,
        via ? el('div', { class: 'by' }, providerPill(via)) : null),
      el('button', { class: 'icon-btn', title: 'Listen', 'aria-label': 'Listen', onclick: () => speak(headword, 'en-US') }, '🔊'),
      closeBtn());

    const examples = (d.examples || []).filter((e) => e?.sentence);

    const body = el('div', { class: 'body' },
      d.translation ? section('Translation',
        el('div', { class: 'translation' },
          d.translation,
          el('button', { class: 'speak-inline', title: 'Listen', onclick: () => speak(d.translation, d.translationLangCode) }, '🔊'))) : null,
      section('Meaning',
        d.meaning ? el('div', {}, d.meaning) : null,
        d.meaningTranslated ? el('div', { class: 'muted' }, d.meaningTranslated) : null),
      section('Word forms', (d.wordForms || []).map((f) => el('div', { class: 'form-row' },
        el('button', { class: 'form-word', title: `Look up “${f.word}”`, onclick: () => lookup(f.word, '') }, f.word),
        f.type && f.type !== 'other' ? el('span', { class: 'form-type' }, f.type) : null,
        f.translation ? el('span', {}, `= ${f.translation}`) : null))),
      section('Similar words', chips(d.synonyms, 'syn')),
      examples.length
        ? section(isSentence ? 'More sentences like this' : 'Example sentences',
          el('ol', {}, examples.map((e) => el('li', {},
            el('div', {}, e.sentence,
              el('button', { class: 'speak-inline', title: 'Listen', onclick: () => speak(e.sentence, 'en-US') }, '🔊')),
            e.translation ? el('div', { class: 'ex-tr' }, e.translation) : null))))
        : null,
      d.usage?.length
        ? section('Common usage', el('div', { class: 'chips' }, d.usage.map((u) => el('span', { class: 'use' },
          `${usageIcon(u.area)} ${u.area}${u.note ? ` (${u.note})` : ''}`))))
        : null,
      partial ? el('div', { class: 'sec writing' }, el('span', { class: 'dot' }), 'Still writing…') : null,
    );

    const foot = el('div', { class: 'foot' },
      el('span', {}, partial ? `✍️ ${isGemini(via) ? 'Gemini' : 'Ollama'} is still writing…` : '✓ Saved to My Words'),
      el('button', { class: 'link', onclick: () => chrome.runtime.sendMessage({ type: 'WORDWISE_OPEN_OPTIONS' }) }, 'Settings'));

    const scroll = card.scrollTop;
    card.replaceChildren(head, body, foot);
    card.scrollTop = partial ? scroll : 0; // don't jump while the answer streams in
    position();
  }
})();
