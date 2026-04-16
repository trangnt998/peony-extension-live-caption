// ─── Messages between popup / background / content ───────────────────────────

export interface StartCaptureMessage {
  type: 'START_CAPTURE';
}

export interface StopCaptureMessage {
  type: 'STOP_CAPTURE';
}

/** Background → Content: start/stop speech recognition */
export interface StartRecognitionMessage {
  type: 'START_RECOGNITION';
}

export interface StopRecognitionMessage {
  type: 'STOP_RECOGNITION';
}

/** Content → Background: recognition result */
export interface SpeechResultMessage {
  type: 'SPEECH_RESULT';
  text: string;
  isFinal: boolean;
}

/** Background → Content: translation result */
export interface TranslateResultMessage {
  type: 'TRANSLATE_RESULT';
  original: string;
  translated: string;
  isFinal: boolean;
}

export type ExtensionMessage =
  | StartCaptureMessage
  | StopCaptureMessage
  | StartRecognitionMessage
  | StopRecognitionMessage
  | SpeechResultMessage
  | TranslateResultMessage;

// ─── Storage schema ───────────────────────────────────────────────────────────

export interface ExtensionSettings {
  captureMode: 'auto' | 'mic' | 'meet_cc';
  captionEnabled: boolean;
  overlayOpacity: number;
  fontSize: number;
  overlayPosition: { x: number; y: number };
  overlayWidth: number;   // px, 200–900
  overlayHeight: number;  // px, 80–400, 0 = auto
  maxSentences: number;   // 3–10
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  captureMode: 'auto',
  captionEnabled: true,
  overlayOpacity: 0.85,
  fontSize: 16,
  overlayPosition: { x: 20, y: 20 },
  overlayWidth: 480,
  overlayHeight: 0,
  maxSentences: 5,
};
