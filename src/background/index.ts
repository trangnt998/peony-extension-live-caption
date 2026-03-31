import type {
  SpeechResultMessage,
  TranslateResultMessage,
} from '../shared/types';

// ─── State ────────────────────────────────────────────────────────────────────
let activeTabId: number | null = null;
let translateTimer: ReturnType<typeof setTimeout> | null = null;
let pendingInterimText = '';
let isCapturing = false;

// ─── Google Translate (public endpoint, no API key) ──────────────────────────
async function translateText(text: string): Promise<string> {
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', 'en');
  url.searchParams.set('tl', 'vi');
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', text);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json() as [[string, string][]][];
  return data[0].map((chunk) => chunk[0]).filter(Boolean).join('');
}

// ─── Relay: background → content script ──────────────────────────────────────
function sendToContent(tabId: number, message: object): void {
  chrome.tabs.sendMessage(tabId, message, () => {
    if (chrome.runtime.lastError) {
      // Tab has no content script (chrome:// pages, etc.) — expected
    }
  });
}

// ─── Handle speech → translate → relay to content ────────────────────────────
async function handleSpeechResult(msg: SpeechResultMessage, senderTabId: number): Promise<void> {
  if (!msg.isFinal) {
    pendingInterimText = msg.text;
    if (translateTimer) clearTimeout(translateTimer);
    translateTimer = setTimeout(async () => {
      if (!pendingInterimText || !isCapturing) return;
      try {
        const translated = await translateText(pendingInterimText);
        if (!isCapturing) return;
        const result: TranslateResultMessage = {
          type: 'TRANSLATE_RESULT',
          original: pendingInterimText,
          translated,
          isFinal: false,
        };
        sendToContent(senderTabId, result);
      } catch (_) { /* ignore interim errors */ }
    }, 600);
    return;
  }

  if (translateTimer) clearTimeout(translateTimer);
  pendingInterimText = '';
  if (!isCapturing) return;
  try {
    const translated = await translateText(msg.text);
    if (!isCapturing) return;
    const result: TranslateResultMessage = {
      type: 'TRANSLATE_RESULT',
      original: msg.text,
      translated,
      isFinal: true,
    };
    sendToContent(senderTabId, result);
  } catch (err) {
    console.warn('[Peony BG] translate error:', err);
  }
}

// ─── Message listener ─────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // ── From popup: start ────────────────────────────────────────────────────
  if (message?.type === 'START_CAPTURE') {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      if (tabId == null) {
        sendResponse({ ok: false, error: 'No active tab' });
        return;
      }
      activeTabId = tabId;
      isCapturing = true;
      chrome.storage.local.set({ isCapturing: true, activeTabId: tabId });
      sendToContent(tabId, { type: 'START_RECOGNITION' });
      sendResponse({ ok: true });
    });
    return true;
  }

  // ── From popup or content (overlay close button): stop ───────────────────
  if (message?.type === 'STOP_CAPTURE') {
    isCapturing = false;
    if (translateTimer) { clearTimeout(translateTimer); translateTimer = null; }
    pendingInterimText = '';
    if (activeTabId != null) {
      sendToContent(activeTabId, { type: 'STOP_RECOGNITION' });
    }
    activeTabId = null;
    chrome.storage.local.set({ isCapturing: false });
    sendResponse({ ok: true });
    return true;
  }

  // ── From content script: speech result ───────────────────────────────────
  if (message?.type === 'SPEECH_RESULT') {
    const tabId = sender.tab?.id ?? activeTabId;
    if (tabId != null) {
      handleSpeechResult(message as SpeechResultMessage, tabId);
    }
    return false;
  }

  return false;
});

console.log('[Peony] Background service worker started.');
