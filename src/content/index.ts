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
let isMicRunning = false;

function startMicRecognition(): void {
  if (isMicRunning) return;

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
      stopMicRecognition();
    } else if (e.error === 'no-speech') {
      setOverlayStatus('🎙 Đang nghe...'); // expected, keep going
    } else {
      setOverlayStatus(`⚠ ${e.error}`, '#fbbf24');
    }
  };

  recognition.onend = () => {
    // Auto-restart on end (continuous mode sometimes stops on its own)
    if (isMicRunning) setTimeout(() => recognition?.start(), 300);
  };

  isMicRunning = true;
  recognition.start();
  console.log('[Peony Content] Recognition started.');
}

function stopMicRecognition(): void {
  isMicRunning = false;
  recognition?.abort();
  recognition = null;
  console.log('[Peony Content] Mic Recognition stopped.');
}

// ─── Google Meet CC Recognition ───────────────────────────────────────────────
let meetObserver: MutationObserver | null = null;
let isMeetRunning = false;
let meetSilenceTimer: number | null = null;

// Track state per block: full text we last saw
let knownBlocks: string[] = [];
let lastActiveText = '';

function getMeetCaptionBlocks(): string[] {
  const blocks = document.querySelectorAll('.nMcdL');
  if (blocks.length > 0) {
    return Array.from(blocks).map(block => {
      const textEl = block.querySelector('.ygicle');
      return textEl ? (textEl as HTMLElement).innerText.replace(/\n/g, ' ').trim() : '';
    });
  }
  const region = document.querySelector('[role="region"][aria-label="Captions"]');
  if (region) {
    const textEl = region.querySelector('.ygicle') || region.querySelector('div:nth-child(2)');
    if (textEl) return [(textEl as HTMLElement).innerText.replace(/\n/g, ' ').trim()];
  }
  return [];
}

function startMeetCCMode(): void {
  if (isMeetRunning) return;
  isMeetRunning = true;

  // Snapshot current blocks so we ignore pre-existing text
  knownBlocks = getMeetCaptionBlocks().slice();
  lastActiveText = '';

  meetObserver = new MutationObserver(() => {
    if (!isMeetRunning) return;

    const blocks = getMeetCaptionBlocks();
    if (blocks.length === 0) return;

    // --- Handle completed blocks (all except the last) ---
    // If new blocks appeared, the previous "last" block is now complete
    for (let i = knownBlocks.length - 1; i < blocks.length - 1; i++) {
      if (i < 0) continue;
      const text = blocks[i].trim();
      // Skip if this block was fully known at start
      if (i < knownBlocks.length && text === knownBlocks[i]) continue;
      if (!text) continue;

      const finalMsg: SpeechResultMessage = {
        type: 'SPEECH_RESULT',
        text,
        isFinal: true,
      };
      chrome.runtime.sendMessage(finalMsg);
    }

    // --- Handle active block (the last one) ---
    const activeText = blocks[blocks.length - 1].trim();
    if (activeText && activeText !== lastActiveText) {
      lastActiveText = activeText;

      // If this block existed at snapshot time, only show text beyond what we knew
      const knownText = (blocks.length <= knownBlocks.length)
        ? knownBlocks[blocks.length - 1] ?? ''
        : '';
      const displayText = (knownText && activeText.startsWith(knownText))
        ? activeText.slice(knownText.length).trim()
        : activeText;

      if (displayText) {
        updateInterimOriginal(displayText);
        const msg: SpeechResultMessage = {
          type: 'SPEECH_RESULT',
          text: displayText,
          isFinal: false,
        };
        chrome.runtime.sendMessage(msg);
      }

      // If no update for 2s, flush as final
      if (meetSilenceTimer) clearTimeout(meetSilenceTimer);
      meetSilenceTimer = window.setTimeout(() => {
        if (!lastActiveText || !isMeetRunning) return;
        const knownT = (blocks.length <= knownBlocks.length)
          ? knownBlocks[blocks.length - 1] ?? ''
          : '';
        const finalText = (knownT && lastActiveText.startsWith(knownT))
          ? lastActiveText.slice(knownT.length).trim()
          : lastActiveText;
        if (finalText) {
          const finalMsg: SpeechResultMessage = {
            type: 'SPEECH_RESULT',
            text: finalText,
            isFinal: true,
          };
          chrome.runtime.sendMessage(finalMsg);
        }
        // Update snapshot so we don't re-process
        knownBlocks = getMeetCaptionBlocks().slice();
        lastActiveText = '';
      }, 2000);
    }

    // Keep knownBlocks length in sync (but don't overwrite text — only extend)
    while (knownBlocks.length < blocks.length) {
      knownBlocks.push('');
    }
  });

  meetObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  console.log('[Peony Content] Meet CC Recognition started.');
}

function stopMeetCCMode(): void {
  isMeetRunning = false;
  meetObserver?.disconnect();
  meetObserver = null;
  if (meetSilenceTimer) {
    clearTimeout(meetSilenceTimer);
    meetSilenceTimer = null;
  }
  console.log('[Peony Content] Meet CC Recognition stopped.');
}

async function handleStartRecognition(): Promise<void> {
  const raw = await chrome.storage.local.get('captureMode');
  const mode = raw['captureMode'] ?? 'auto';

  clearOverlayHistory();
  
  let useMeet = false;
  if (mode === 'meet_cc') {
    useMeet = true;
  } else if (mode === 'auto') {
    useMeet = window.location.hostname === 'meet.google.com';
  }

  if (useMeet) {
    startMeetCCMode();
    setOverlayStatus('Đang đọc Meet CC...');
  } else {
    startMicRecognition();
    setOverlayStatus('🎙 Đang nghe...');
  }
  setOverlayVisible(true);
}

function handleStopRecognition(): void {
  stopMicRecognition();
  stopMeetCCMode();
  setOverlayVisible(false);
}

// ─── Init ─────────────────────────────────────────────────────────────────────
(async () => {
  const raw = await chrome.storage.local.get(null);
  const settings: ExtensionSettings = {
    captureMode: raw['captureMode'] ?? DEFAULT_SETTINGS.captureMode,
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
      handleStartRecognition();
    }

    if (message?.type === 'STOP_RECOGNITION') {
      handleStopRecognition();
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
  if (raw['isCapturing']) {
    handleStartRecognition();
  }
})();
