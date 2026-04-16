# Peony Live Caption

A Chrome extension that displays live captions and real-time translation **(EN → VI)** from any tab, powered by the Web Speech API, Google Meet CC integration, and Google Translate.

## Features

- **Two capture modes:**
  - **Microphone** — Real-time speech recognition via Web Speech API (works on any tab)
  - **Google Meet CC** — Reads captions directly from Google Meet's closed captions via DOM (works with headphones, no mic needed)
- **Auto mode** — Automatically selects Meet CC on `meet.google.com`, Microphone on other tabs
- Automatic EN → VI translation via Google Translate public endpoint (no API key required)
- Draggable overlay with customizable size, opacity, and font size
- Displays both original text (grey) and translation (white)
- Settings are persisted and applied instantly without a page reload

## Usage

1. Click the Peony icon in the toolbar to open the popup
2. Select capture mode:
   - **Auto (recommended)** — detects Google Meet automatically
   - **Microphone** — always use mic (any website)
   - **Google Meet CC** — always read Meet captions
3. Click **Start** to begin translating
4. **For Google Meet CC mode:** you must enable captions in Meet first (press `C` or click the CC button)

## Installation (from source)

> Requirements: Node.js >= 18, npm >= 9

1. Clone the repo and install dependencies:

```bash
git clone <repo-url>
cd peony-extension-live-caption
npm install
```

2. Build the extension:

```bash
npm run build
```

3. Open Chrome and navigate to `chrome://extensions/`
4. Enable **Developer mode** (top-right toggle)
5. Click **Load unpacked** and select the `dist/` folder
6. The Peony icon will appear in the toolbar — click it to open the popup and start translating

## Development

```bash
# Watch mode: rebuild on file changes
npm run dev
```

After each automatic rebuild, go to `chrome://extensions/` and click **reload** on the extension card.

Source structure:

```
src/
  background/   # Service worker: receives speech results, calls translate, relays to content
  content/      # Content script: speech recognition + Meet CC reader + overlay UI
  popup/        # Popup HTML/CSS/TS: controls & settings
  shared/       # Shared types (messages, settings)
```

## Tech Stack

| Tool | Role |
|---|---|
| TypeScript | Primary language |
| Vite + @crxjs/vite-plugin | Build & hot-reload for Chrome Extension MV3 |
| Web Speech API | Speech recognition (browser-native, no key needed) |
| MutationObserver | Google Meet CC caption extraction |
| Google Translate (public) | EN → VI translation (no key needed) |

## License

MIT
