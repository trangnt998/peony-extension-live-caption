import type { TranslateResultMessage, ExtensionSettings, SpeechResultMessage } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';
import { getOrCreateOverlay, updateOverlayText, updateInterimOriginal, setOverlayVisible, setOverlayStatus, setOverlaySize, clearOverlayHistory, setFontSize, setMaxSentences } from './overlay';

// ─── webkitSpeechRecognition types ────────────────────────────────────────────
declare class webkitSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
declare interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
declare interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

// ─── Speech Recognition ───────────────────────────────────────────────────────
let recognition: webkitSpeechRecognition | null = null;
let isRunning = false;

function startRecognition(): void {
  if (isRunning) return;

  recognition = new webkitSpeechRecognition();
  recognition.lang = 'en-US';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onresult = (e: SpeechRecognitionEvent) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i];
      const text = result[0].transcript.trim();
      if (!text) continue;

      // Show original text immediately, keeping the last translation to avoid flicker
      if (!result.isFinal) {
        updateInterimOriginal(text);
      }

      const msg: SpeechResultMessage = {
        type: 'SPEECH_RESULT',
        text,
        isFinal: result.isFinal,
      };
      chrome.runtime.sendMessage(msg);
    }
  };

  recognition.onerror = (e: SpeechRecognitionErrorEvent) => {
    console.warn('[Peony Content] Speech error:', e.error);
    if (e.error === 'not-allowed') {
      setOverlayStatus('❌ Cần cho phép microphone', '#f87171');
      setOverlayVisible(true);
      stopRecognition();
    } else if (e.error === 'no-speech') {
      setOverlayStatus('🎙 Đang nghe...'); // expected, keep going
    } else {
      setOverlayStatus(`⚠ ${e.error}`, '#fbbf24');
    }
  };

  recognition.onend = () => {
    // Auto-restart on end (continuous mode sometimes stops on its own)
    if (isRunning) setTimeout(() => recognition?.start(), 300);
  };

  isRunning = true;
  recognition.start();
  console.log('[Peony Content] Recognition started.');
}

function stopRecognition(): void {
  isRunning = false;
  recognition?.abort();
  recognition = null;
  console.log('[Peony Content] Recognition stopped.');
}

// ─── Init ─────────────────────────────────────────────────────────────────────
(async () => {
  const raw = await chrome.storage.local.get(null);
  const settings: ExtensionSettings = {
    captionEnabled: raw['captionEnabled'] ?? DEFAULT_SETTINGS.captionEnabled,
    overlayOpacity: raw['overlayOpacity'] ?? DEFAULT_SETTINGS.overlayOpacity,
    fontSize: raw['fontSize'] ?? DEFAULT_SETTINGS.fontSize,
    overlayPosition: raw['overlayPosition'] ?? DEFAULT_SETTINGS.overlayPosition,
    overlayWidth: raw['overlayWidth'] ?? DEFAULT_SETTINGS.overlayWidth,
    overlayHeight: raw['overlayHeight'] ?? DEFAULT_SETTINGS.overlayHeight,
    maxSentences: raw['maxSentences'] ?? DEFAULT_SETTINGS.maxSentences,
  };

  setMaxSentences(settings.maxSentences);

  getOrCreateOverlay({
    enabled: settings.captionEnabled,
    opacity: settings.overlayOpacity,
    fontSize: settings.fontSize,
    position: settings.overlayPosition,
    width: settings.overlayWidth,
    height: settings.overlayHeight,
  });
  setOverlayVisible(false);

  // ─── Receive commands from background ─────────────────────────────────────
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'START_RECOGNITION') {
      clearOverlayHistory();
      startRecognition();
      setOverlayStatus('🎙 Đang nghe...');
      setOverlayVisible(true);
    }

    if (message?.type === 'STOP_RECOGNITION') {
      stopRecognition();
      setOverlayVisible(false);
    }

    if (message?.type === 'TRANSLATE_RESULT') {
      const msg = message as TranslateResultMessage;
      updateOverlayText(msg.original, msg.translated, msg.isFinal);
      setOverlayVisible(true);
    }

    if (message?.type === 'UPDATE_OVERLAY') {
      const el = document.getElementById('peony-caption-overlay');
      if (!el) return;
      if (message.overlayWidth != null) setOverlaySize(message.overlayWidth as number, parseInt(el.style.height) || 0);
      if (message.overlayHeight != null) setOverlaySize(parseInt(el.style.width) || 480, message.overlayHeight as number);
      if (message.overlayOpacity != null) el.style.background = `rgba(15,15,15,${message.overlayOpacity})`;
      if (message.fontSize != null) {
        setFontSize(message.fontSize as number);
      }
      if (message.maxSentences != null) {
        setMaxSentences(message.maxSentences as number);
      }
    }
  });

  // Restore state if the page was reloaded while capturing
  if (raw['isCapturing'] && raw['activeTabId']) {
    const tabs = await new Promise<chrome.tabs.Tab[]>((r) =>
      chrome.tabs.query({ active: true, currentWindow: true }, r)
    );
    if (tabs[0]?.id === raw['activeTabId']) {
      startRecognition();
      setOverlayVisible(true);
    }
  }
})();
