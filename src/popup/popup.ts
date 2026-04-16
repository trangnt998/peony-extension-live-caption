import type { StartCaptureMessage, StopCaptureMessage, ExtensionSettings } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';

let isCapturing = false;
let activeTabId: number | null = null;

const btnToggle = document.getElementById('btn-toggle') as HTMLButtonElement;
const btnLabel = document.getElementById('btn-label') as HTMLSpanElement;
const statusText = document.getElementById('status-text') as HTMLParagraphElement;
const dot = btnToggle.querySelector('.dot') as HTMLSpanElement;

function setUI(capturing: boolean): void {
  isCapturing = capturing;
  chrome.storage.local.set({ isCapturing: capturing });
  if (capturing) {
    btnToggle.className = 'btn-stop';
    btnLabel.textContent = 'Dừng dịch';
    statusText.textContent = 'Đang nghe & dịch...';
    statusText.className = 'status recording';
    dot.style.animation = '';
  } else {
    btnToggle.className = 'btn-start';
    btnLabel.textContent = 'Bắt đầu dịch';
    statusText.textContent = 'Sẵn sàng';
    statusText.className = 'status';
  }
}

function setError(msg: string): void {
  statusText.textContent = msg;
  statusText.className = 'status error';
}

// Send message to the active tab to update the overlay immediately (no reload needed)
function liveUpdateOverlay(data: object): void {
  if (activeTabId != null) {
    chrome.tabs.sendMessage(activeTabId, { type: 'UPDATE_OVERLAY', ...data }, () => {
      if (chrome.runtime.lastError) { /* tab has no content script yet */ }
    });
  }
}

async function init(): Promise<void> {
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

  activeTabId = raw['activeTabId'] ?? null;
  setUI(raw['isCapturing'] ?? false);

  const captureModeEl = document.getElementById('capture-mode') as HTMLSelectElement;
  captureModeEl.value = settings.captureMode;

  // ─── Populate sliders ──────────────────────────────────────────────────────
  const fontSizeEl = document.getElementById('font-size') as HTMLInputElement;
  const fontSizeValue = document.getElementById('font-size-value')!;
  const opacityEl = document.getElementById('opacity') as HTMLInputElement;
  const opacityValue = document.getElementById('opacity-value')!;
  const widthEl = document.getElementById('overlay-width') as HTMLInputElement;
  const widthValue = document.getElementById('overlay-width-value')!;
  const heightEl = document.getElementById('overlay-height') as HTMLInputElement;
  const heightValue = document.getElementById('overlay-height-value')!;
  const maxSentencesEl = document.getElementById('max-sentences') as HTMLInputElement;
  const maxSentencesValue = document.getElementById('max-sentences-value')!;

  fontSizeEl.value = String(settings.fontSize);
  fontSizeValue.textContent = String(settings.fontSize);

  opacityEl.value = String(Math.round(settings.overlayOpacity * 100));
  opacityValue.textContent = String(Math.round(settings.overlayOpacity * 100));

  widthEl.value = String(settings.overlayWidth);
  widthValue.textContent = `${settings.overlayWidth}`;

  heightEl.value = String(settings.overlayHeight);
  heightValue.textContent = settings.overlayHeight > 0 ? `${settings.overlayHeight}` : 'Auto';

  maxSentencesEl.value = String(settings.maxSentences);
  maxSentencesValue.textContent = String(settings.maxSentences);

  // ─── Events ────────────────────────────────────────────────────────────────

  btnToggle.addEventListener('click', async () => {
    if (isCapturing) {
      const msg: StopCaptureMessage = { type: 'STOP_CAPTURE' };
      await chrome.runtime.sendMessage(msg);
      setUI(false);
    } else {
      statusText.textContent = 'Đang kết nối...';
      statusText.className = 'status';
      const msg: StartCaptureMessage = { type: 'START_CAPTURE' };
      chrome.runtime.sendMessage(msg, (response: { ok: boolean; error?: string } | undefined) => {
        if (chrome.runtime.lastError) {
          setError('Lỗi: ' + (chrome.runtime.lastError.message ?? 'unknown'));
          return;
        }
        if (!response?.ok) {
          setError(response?.error ? `Lỗi: ${response.error}` : 'Không thể bắt đầu. Thử lại.');
          return;
        }
        chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
          activeTabId = tabs[0]?.id ?? null;
        });
        setUI(true);
      });
    }
  });

  captureModeEl.addEventListener('change', () => {
    const val = captureModeEl.value;
    chrome.storage.local.set({ captureMode: val });
  });

  fontSizeEl.addEventListener('input', () => {
    const val = Number(fontSizeEl.value);
    fontSizeValue.textContent = String(val);
    chrome.storage.local.set({ fontSize: val });
    liveUpdateOverlay({ fontSize: val });
  });

  opacityEl.addEventListener('input', () => {
    const pct = Number(opacityEl.value);
    opacityValue.textContent = String(pct);
    chrome.storage.local.set({ overlayOpacity: pct / 100 });
    liveUpdateOverlay({ overlayOpacity: pct / 100 });
  });

  widthEl.addEventListener('input', () => {
    const val = Number(widthEl.value);
    widthValue.textContent = `${val}`;
    chrome.storage.local.set({ overlayWidth: val });
    liveUpdateOverlay({ overlayWidth: val });
  });

  heightEl.addEventListener('input', () => {
    const val = Number(heightEl.value);
    heightValue.textContent = val > 0 ? `${val}` : 'Auto';
    chrome.storage.local.set({ overlayHeight: val });
    liveUpdateOverlay({ overlayHeight: val });
  });

  maxSentencesEl.addEventListener('input', () => {
    const val = Number(maxSentencesEl.value);
    maxSentencesValue.textContent = String(val);
    chrome.storage.local.set({ maxSentences: val });
    liveUpdateOverlay({ maxSentences: val });
  });
}

// Sync UI when state changes from outside (e.g. closing the overlay)
chrome.storage.onChanged.addListener((changes) => {
  if ('isCapturing' in changes) {
    const newVal = changes['isCapturing'].newValue as boolean;
    if (!newVal && isCapturing) setUI(false);
  }
});

init();
