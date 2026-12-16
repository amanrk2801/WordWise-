// Settings + shared error type.

export const DEFAULT_SETTINGS = {
  provider: 'gemini', // 'gemini' (cloud, works for everyone) | 'ollama' (local, needs Ollama installed)
  targetLanguage: 'Hindi',
  // Gemini
  apiKey: '',
  model: 'gemini-3.8-flash',
  // Ollama
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'qwen2.5:3b',
  // AI Governance Gateway (optional usage tracking + quota). Off while govUrl or govKey is empty.
  govUrl: '',
  govKey: '',
  userEmail: '',
};

export const LANGUAGES = [
  'Hindi', 'Marathi', 'Bengali', 'Gujarati', 'Punjabi', 'Tamil', 'Telugu', 'Kannada',
  'Malayalam', 'Odia', 'Urdu', 'Nepali', 'Spanish', 'French', 'German', 'Italian',
  'Portuguese', 'Russian', 'Arabic', 'Turkish', 'Indonesian', 'Chinese (Simplified)',
  'Japanese', 'Korean',
];

// Speech-synthesis language codes (used by the 🔊 buttons).
const LANG_CODES = {
  Hindi: 'hi-IN', Marathi: 'mr-IN', Bengali: 'bn-IN', Gujarati: 'gu-IN', Punjabi: 'pa-IN', Tamil: 'ta-IN',
  Telugu: 'te-IN', Kannada: 'kn-IN', Malayalam: 'ml-IN', Odia: 'or-IN', Urdu: 'ur-IN', Nepali: 'ne-NP',
  Spanish: 'es-ES', French: 'fr-FR', German: 'de-DE', Italian: 'it-IT', Portuguese: 'pt-PT', Russian: 'ru-RU',
  Arabic: 'ar-SA', Turkish: 'tr-TR', Indonesian: 'id-ID', 'Chinese (Simplified)': 'zh-CN', Japanese: 'ja-JP', Korean: 'ko-KR',
};
export const langCode = (language) => LANG_CODES[language] || '';

export class WordWiseError extends Error {
  // needsSettings → the popup shows an "Open settings" button instead of "Try again".
  constructor(message, needsSettings = false, code = '') {
    super(message);
    this.needsSettings = needsSettings;
    this.code = code;
  }
}

export async function getSettings() {
  return chrome.storage.local.get(DEFAULT_SETTINGS);
}

export function providerLabel(settings) {
  return settings.provider === 'gemini'
    ? `Gemini API · ${settings.model}`
    : `Ollama (local) · ${settings.ollamaModel}`;
}
