# WordWise — learn English while you read

Select any word, phrase or sentence on a website, right-click → **Explain "…" with WordWise**
(or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd>). A small popup shows:

- Pronunciation (IPA) and 🔊 listen
- Translation (English ⇄ your language, e.g. Hindi)
- Simple meaning (English + your language)
- Word forms (acquire → acquisition → acquisitions) — click one to look it up
- Similar words — click one to look it up too
- Example sentences with translations, and 🔊 listen
- Common usage — where the word is used (🏢 Business, ⚽ Sports…)

Or click the toolbar icon, type any word or sentence in the search box and press <kbd>Enter</kbd>.

Every lookup is saved to **My Words** (click the toolbar icon). Typing in the search box also filters your saved words.

## Choose your AI (Settings)

Gemini is the default for new users (it works without installing anything). Ollama works only on the same computer (`localhost`).

| | 🖥️ Local — Ollama | ☁️ Cloud — Gemini |
|---|---|---|
| Cost | Free, unlimited | Free daily allowance, then paid |
| Privacy | Stays on your computer | Sent to Google |
| Speed (this laptop, CPU only) | Translation in ~5–15 s, full answer ~45–100 s | ~2–5 s |
| English meaning / synonyms / examples | Good | Excellent |
| Hindi translations | Often inaccurate with small models | Accurate |

Answers from Ollama **stream in** — the translation and meaning appear first while the rest is still being written.

### Ollama setup

1. Install from https://ollama.com/download and open it.
2. In PowerShell: `ollama pull qwen2.5:3b` (default model).
3. Settings → **Local — Ollama** → **Test connection**.

If the test says *blocked*: run `setx OLLAMA_ORIGINS "chrome-extension://*"`, quit Ollama from the tray and reopen it.
(Usually not needed — the extension rewrites the Origin header for its own requests.)

### Gemini setup

Get a key at https://aistudio.google.com/apikey → Settings → **Cloud — Gemini** → paste → **Test connection**.
If a model is retired, WordWise switches to the newest available Flash model automatically.

## Usage tracking — AI Governance (optional)

Settings → **3. Usage tracking**: gateway URL (e.g. `http://localhost:8000`), gateway key (`sk-gov-…`, created
for an application in the AI Governance dashboard) and your email → **Test gateway**.

Every Gemini / Ollama call then does `POST /v1/quota/check` before (a used-up budget or rate limit blocks the
lookup with a message) and `POST /v1/usage/report` after (model, tokens, latency, status, `feature` =
explain / translate / test). Usage shows per user (your email) in the dashboard. Only these numbers and the email
are sent, never the selected text. Ollama calls are counted at cost 0. If the gateway is down, lookups still work.
Leave URL or key empty to turn it off. Cached lookups (same word again) don't call the AI, so they aren't counted.

## Install the extension

1. Open `chrome://extensions`, turn on **Developer mode**.
2. **Load unpacked** → pick this folder.
3. After code changes: click ↻ on the extension card and refresh open tabs.

## Publish to the Chrome Web Store

1. Bump `version` in `manifest.json`, then run `powershell -ExecutionPolicy Bypass -File .\build.ps1`.
2. Upload `dist/wordwise-<version>.zip` in the Developer Dashboard (one-time $5 account fee).
3. Copy the texts from `store/listing.md`, add screenshots, and paste your hosted privacy policy URL.

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Extension config (Manifest V3) |
| `background.js` | Context menu, shortcut, streaming lookups over a port, history, Ollama header rule |
| `ai.js` | Routes a lookup to the chosen provider |
| `ollama.js` / `gemini.js` | Provider clients (Ollama streams; non-English input is translated first, then explained) |
| `governance.js` | Optional AI Governance quota check + usage report around each AI call |
| `prompt.js` | Shared prompt, JSON schema, partial-JSON parser, result cleanup |
| `settings.js` | Defaults, languages, error type |
| `build.ps1` | Builds `dist/wordwise-<version>.zip` for the Chrome Web Store |
| `docs/privacy-policy.html` | Privacy policy (host it, e.g. GitHub Pages, and link it in the store) |
| `store/listing.md` | Store description, permission justifications, privacy answers |
| `postman/` | One request that compares your installed Ollama models (not part of the extension) |
| `content.js` | In-page popup (Shadow DOM so websites can't break its style) |
| `options/`, `popup/` | Settings page, saved-word list |

Doesn't work on `chrome://` pages, the Chrome Web Store or Chrome's PDF viewer (Chrome blocks extensions there).
