# Chrome Web Store listing — copy & paste

## Name
WordWise - Meaning, Translation & Examples

## Summary (max 132 characters)
Select a word or sentence, right-click, and learn its meaning, translation, similar words and example sentences.

## Category
Education

## Language
English

## Description
Improve your English while you read. Select any word, phrase or sentence on any website, right-click and choose "Explain with WordWise". A small popup shows:

• Translation — into Hindi or 23 other languages (and back into English)
• Meaning — in simple English, plus in your language
• Pronunciation — how to say the word (IPA)
• Word forms — the whole word family (acquire, acquisition, acquisitions)
• Similar words — click one to look it up too
• Example sentences — everyday sentences that show how to use it, with translations
• Common usage — where the word is used (business, sports, daily life…)
• 🔊 Listen — hear the word, translation and examples

Want to check a word that isn't on the page? Click the toolbar icon and type it in the search box.

Every word you look up is saved in "My Words" (toolbar icon) so you can review it later.

Choose your AI:
☁️ Google Gemini (recommended) — fastest and best quality. Uses your own free API key from aistudio.google.com.
🖥️ Ollama (local) — free, unlimited and fully private. Runs on your own computer; you need to install Ollama first.

Shortcut: Alt+Shift+E explains the current selection.

Privacy: WordWise has no server. Selected text is sent only to the AI you choose; your settings, key and word history stay on your device.

## Single purpose (Privacy tab)
Explains text the user selects on a web page (translation, meaning, similar words and example sentences) to help them learn English.

## Permission justifications (Privacy tab)
- contextMenus: Adds "Explain with WordWise" to the right-click menu for selected text.
- activeTab: Lets the extension show the explanation popup on the current tab, only after the user clicks the menu item or presses the shortcut.
- scripting: Injects the explanation popup into the current tab when the user asks for it (no code runs on pages otherwise).
- storage: Saves the user's settings, their own Gemini API key and their word history locally on their device.
- declarativeNetRequestWithHostAccess: Ollama (a local AI app) rejects requests from browser extensions by default. One rule sets the Origin header only on this extension's own requests to localhost so the user's local Ollama accepts them.
- Host permission generativelanguage.googleapis.com: Calls the Google Gemini API with the user's own API key.
- Host permission localhost / 127.0.0.1: Talks to Ollama running on the user's own computer.

## Remote code
No, I am not using remote code. (All JavaScript is in the package; the AI APIs only return JSON data.)

## Data usage (Privacy tab)
Tick: "Website content" (the text the user selects is sent to the AI provider they choose to generate the explanation).
Certify: not sold to third parties; not used for unrelated purposes; not used for creditworthiness/lending.

## Privacy policy URL
Host docs/privacy-policy.html (e.g. GitHub Pages) and paste its URL here.

## Images needed
- Store icon 128×128: icons/icon128.png
- Screenshots 1280×800 (1–5): take them of the popup on a real page, the Settings page and My Words.
- Small promo tile 440×280 (optional but recommended).
