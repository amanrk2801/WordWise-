const $ = (id) => document.getElementById(id);
let history = [];

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function speak(text) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

function render() {
  const q = $('search').value.trim().toLowerCase();
  const items = q
    ? history.filter((h) => [h.text, h.headword, h.translation, h.meaning].some((v) => v?.toLowerCase().includes(q)))
    : history;

  $('count').textContent = history.length ? `(${history.length})` : '';
  $('empty').hidden = history.length > 0;
  $('clear').hidden = history.length === 0;

  const list = $('list');
  list.replaceChildren();
  for (const h of items) {
    const li = el('li');
    const top = el('div', 'top');
    top.append(el('span', 'word', h.headword || h.text));
    if (h.partOfSpeech) top.append(el('span', 'pos', h.partOfSpeech));
    const sp = el('button', 'speak', '🔊');
    sp.title = 'Listen';
    sp.addEventListener('click', (e) => { e.stopPropagation(); speak(h.headword || h.text); });
    top.append(sp);

    const details = el('div', 'details');
    if (h.pronunciation) details.append(el('div', 'muted', h.pronunciation));
    if (h.meaning) details.append(el('div', '', h.meaning));
    if (h.meaningTranslated) details.append(el('div', 'muted', h.meaningTranslated));
    if (h.example) details.append(el('div', '', `“${h.example}”`));
    details.append(el('div', 'muted', `${new Date(h.ts).toLocaleString()}${h.via ? ` · ${/^gemini/i.test(h.via) ? '☁️' : '🖥️'} ${h.via}` : ''}`));

    li.append(top, el('div', 'tr', h.translation), details);
    li.addEventListener('click', () => li.classList.toggle('open'));
    list.append(li);
  }
}

async function init() {
  const { history: h = [], apiKey = '', provider = 'gemini' } = await chrome.storage.local.get(['history', 'apiKey', 'provider']);
  history = h;
  $('noKey').hidden = provider !== 'gemini' || Boolean(apiKey);
  render();
}

$('search').addEventListener('input', render);
$('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('addKey').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('clear').addEventListener('click', async () => {
  if (!confirm('Delete all saved words?')) return;
  await chrome.storage.local.set({ history: [] });
  history = [];
  render();
});

init();
