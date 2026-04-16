const OVERLAY_ID = 'peony-caption-overlay';

export interface OverlayState {
  enabled: boolean;
  opacity: number;
  fontSize: number;
  position: { x: number; y: number };
  width: number;    // px
  height: number;   // px, 0 = auto
}

// ─── Module-level state ───────────────────────────────────────────────────────
let _contentEl: HTMLElement | null = null;
let _jumpBtn: HTMLElement | null = null;
let _userScrolled = false;
let _fontSize = 16;
let _maxSentences = 5;
let _history: { original: string; translated: string }[] = [];
let _interim: { original: string; translated: string } | null = null;

// ─── Internal renderers ───────────────────────────────────────────────────────

function createRow(original: string, translated: string, opacity: number, isInterim: boolean): HTMLElement {
  const row = document.createElement('div');
  row.style.marginBottom = '8px';

  const origP = document.createElement('p');
  Object.assign(origP.style, {
    margin: '0 0 2px 0',
    fontSize: `${_fontSize - 2}px`,
    color: `rgba(255,255,255,${(opacity * 0.55).toFixed(2)})`,
    lineHeight: '1.4',
    fontStyle: isInterim ? 'italic' : 'normal',
    userSelect: 'text',
  } as Partial<CSSStyleDeclaration>);
  origP.textContent = original;

  const transP = document.createElement('p');
  Object.assign(transP.style, {
    margin: '0',
    fontSize: `${_fontSize}px`,
    color: `rgba(255,255,255,${opacity.toFixed(2)})`,
    fontWeight: '500',
    lineHeight: '1.5',
    fontStyle: isInterim ? 'italic' : 'normal',
    userSelect: 'text',
  } as Partial<CSSStyleDeclaration>);
  transP.textContent = translated || (isInterim ? '...' : '');

  row.appendChild(origP);
  row.appendChild(transP);
  return row;
}

function renderContent(): void {
  if (!_contentEl) return;
  _contentEl.innerHTML = '';

  // Opacity increases from oldest → newest
  const opacitySteps = [0.2, 0.35, 0.5, 0.7, 1.0];
  const startIdx = Math.max(0, opacitySteps.length - _history.length);

  _history.forEach((item, i) => {
    const opacity = opacitySteps[startIdx + i] ?? 1.0;
    _contentEl!.appendChild(createRow(item.original, item.translated, opacity, false));
  });

  if (_interim) {
    _contentEl.appendChild(createRow(_interim.original, _interim.translated, 0.6, true));
  }

  if (!_userScrolled) {
    _contentEl.scrollTop = _contentEl.scrollHeight;
  }
}

// ─── Overlay creation ─────────────────────────────────────────────────────────

function createOverlay(state: OverlayState): HTMLElement {
  _fontSize = state.fontSize;

  const el = document.createElement('div');
  el.id = OVERLAY_ID;

  Object.assign(el.style, {
    position: 'fixed',
    left: `${state.position.x}px`,
    bottom: `${state.position.y}px`,
    zIndex: '2147483647',
    width: `${state.width}px`,
    height: state.height > 0 ? `${state.height}px` : 'auto',
    minWidth: '200px',
    minHeight: '60px',
    padding: '12px 18px 14px',
    borderRadius: '12px',
    background: `rgba(15, 15, 15, ${state.opacity})`,
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid rgba(255,255,255,0.15)',
    boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    cursor: 'grab',
    userSelect: 'none',
    display: 'none',
    overflow: 'hidden',
    boxSizing: 'border-box',
    flexDirection: 'column',
  } as Partial<CSSStyleDeclaration>);

  // Status bar
  const statusEl = document.createElement('p');
  statusEl.id = 'peony-status';
  Object.assign(statusEl.style, {
    margin: '0 0 8px 0',
    fontSize: '11px',
    color: '#a78bfa',
    letterSpacing: '0.5px',
    textTransform: 'uppercase',
    fontWeight: '600',
    flexShrink: '0',
  } as Partial<CSSStyleDeclaration>);
  statusEl.textContent = '🎙 Đang nghe...';

  // Content area (scrollable, holds multiple sentences)
  const contentEl = document.createElement('div');
  contentEl.id = 'peony-content';
  Object.assign(contentEl.style, {
    overflowY: 'auto',
    flex: '1',
    minHeight: '0',
  } as Partial<CSSStyleDeclaration>);
  _contentEl = contentEl;

  // Detect user scroll — pause auto-scroll when user scrolls up
  contentEl.addEventListener('scroll', () => {
    const atBottom = contentEl.scrollHeight - contentEl.scrollTop - contentEl.clientHeight < 30;
    _userScrolled = !atBottom;
    if (_jumpBtn) _jumpBtn.style.display = _userScrolled ? 'flex' : 'none';
  });

  // "Jump to bottom" button
  const jumpBtn = document.createElement('button');
  jumpBtn.id = 'peony-jump-bottom';
  Object.assign(jumpBtn.style, {
    position: 'absolute',
    bottom: '24px',
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'none',
    alignItems: 'center',
    gap: '4px',
    background: 'rgba(124,58,237,0.9)',
    color: '#fff',
    border: 'none',
    borderRadius: '16px',
    padding: '4px 12px',
    fontSize: '11px',
    fontWeight: '600',
    cursor: 'pointer',
    zIndex: '1',
    boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
  } as Partial<CSSStyleDeclaration>);
  jumpBtn.textContent = '↓ Về cuối';
  jumpBtn.addEventListener('mousedown', (e) => e.stopPropagation());
  jumpBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    _userScrolled = false;
    jumpBtn.style.display = 'none';
    if (_contentEl) _contentEl.scrollTop = _contentEl.scrollHeight;
  });
  _jumpBtn = jumpBtn;

  // Close button (top-right corner)
  const closeBtn = document.createElement('button');
  closeBtn.id = 'peony-close';
  Object.assign(closeBtn.style, {
    position: 'absolute',
    top: '6px',
    right: '8px',
    background: 'transparent',
    border: 'none',
    color: 'rgba(255,255,255,0.45)',
    fontSize: '18px',
    lineHeight: '1',
    cursor: 'pointer',
    padding: '0 2px',
  } as Partial<CSSStyleDeclaration>);
  closeBtn.textContent = '×';
  closeBtn.title = 'Dừng dịch';
  closeBtn.addEventListener('mousedown', (e) => e.stopPropagation());
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    el.style.display = 'none';
    chrome.runtime.sendMessage({ type: 'STOP_CAPTURE' });
  });

  // Resize handle (bottom-right corner)
  const resizeHandle = document.createElement('div');
  resizeHandle.id = 'peony-resize';
  Object.assign(resizeHandle.style, {
    position: 'absolute',
    right: '0',
    bottom: '0',
    width: '16px',
    height: '16px',
    cursor: 'nwse-resize',
    background: 'linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.2) 50%)',
    borderRadius: '0 0 12px 0',
  } as Partial<CSSStyleDeclaration>);

  el.appendChild(closeBtn);
  el.appendChild(resizeHandle);
  el.appendChild(statusEl);
  el.appendChild(contentEl);
  el.appendChild(jumpBtn);

  // ─── Resize logic ──────────────────────────────────────────────────────────
  let isResizing = false;
  let resizeStartX = 0;
  let resizeStartY = 0;
  let resizeStartW = 0;
  let resizeStartH = 0;

  resizeHandle.addEventListener('mousedown', (e) => {
    isResizing = true;
    resizeStartX = e.clientX;
    resizeStartY = e.clientY;
    resizeStartW = el.offsetWidth;
    resizeStartH = el.offsetHeight;
    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    const newW = Math.max(200, resizeStartW + (e.clientX - resizeStartX));
    const newH = Math.max(60, resizeStartH + (e.clientY - resizeStartY));
    el.style.width = `${newW}px`;
    el.style.height = `${newH}px`;
  });

  document.addEventListener('mouseup', () => {
    if (!isResizing) return;
    isResizing = false;
    chrome.storage.local.set({
      overlayWidth: el.offsetWidth,
      overlayHeight: el.offsetHeight,
    });
  });

  // ─── Drag ─────────────────────────────────────────────────────────────────
  let isDragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  el.addEventListener('mousedown', (e) => {
    isDragging = true;
    dragOffsetX = e.clientX - el.getBoundingClientRect().left;
    dragOffsetY = window.innerHeight - e.clientY - parseInt(el.style.bottom || '20');
    el.style.cursor = 'grabbing';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    el.style.left = `${Math.max(0, e.clientX - dragOffsetX)}px`;
    el.style.bottom = `${Math.max(0, window.innerHeight - e.clientY - dragOffsetY)}px`;
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    el.style.cursor = 'grab';
    chrome.storage.local.set({
      overlayPosition: { x: parseInt(el.style.left), y: parseInt(el.style.bottom) },
    });
  });

  return el;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function getOrCreateOverlay(state: OverlayState): HTMLElement {
  let el = document.getElementById(OVERLAY_ID);
  if (!el) {
    el = createOverlay(state);
    if (document.body) {
      document.body.appendChild(el);
    } else {
      document.addEventListener('DOMContentLoaded', () => document.body.appendChild(el!));
    }
  }
  return el;
}

export function setOverlayStatus(text: string, color = '#a78bfa'): void {
  const el = document.getElementById('peony-status');
  if (el) { el.textContent = text; el.style.color = color; }
}

/** Update original text only — preserves current interim translation to avoid flicker. */
export function updateInterimOriginal(original: string): void {
  _interim = { original, translated: _interim?.translated ?? '' };
  renderContent();
}

export function updateOverlayText(original: string, translated: string, isFinal = true): void {
  if (isFinal) {
    _history.push({ original, translated });
    if (_history.length > _maxSentences) _history.shift();
    _interim = null;
  } else {
    _interim = { original, translated };
  }
  renderContent();
  setOverlayStatus(isFinal ? '✓ Đã dịch' : '🎙 Đang nghe...');
}

export function clearOverlayHistory(): void {
  _history = [];
  _interim = null;
  renderContent();
}

export function setFontSize(size: number): void {
  _fontSize = size;
  renderContent();
}

export function setMaxSentences(n: number): void {
  _maxSentences = n;
  // Trim history if user reduces max sentences
  if (_history.length > _maxSentences) _history = _history.slice(-_maxSentences);
  renderContent();
}

export function setOverlaySize(width: number, height: number): void {
  const el = document.getElementById(OVERLAY_ID);
  if (!el) return;
  el.style.width = `${Math.max(200, width)}px`;
  el.style.height = height > 0 ? `${Math.max(60, height)}px` : 'auto';
}

export function setOverlayVisible(visible: boolean): void {
  const el = document.getElementById(OVERLAY_ID);
  if (el) el.style.display = visible ? 'flex' : 'none';
}
