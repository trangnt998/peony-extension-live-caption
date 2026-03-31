# Peony Live Caption

A Chrome extension that displays live captions and real-time translation from any tab **(EN → VI)**, powered by the Web Speech API and Google Translate.

## Features

- Real-time speech recognition via Web Speech API (no API key required)
- Automatic EN → VI translation via Google Translate public endpoint
- Draggable overlay with customizable size, opacity, and font size
- Displays both original text (grey) and translation (white)
- Settings are persisted and applied instantly without a page reload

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
  content/      # Content script: Web Speech API + overlay UI
  popup/        # Popup HTML/CSS/TS: controls & settings
  shared/       # Shared types (messages, settings)
```

## Tech Stack

| Tool | Role |
|---|---|
| TypeScript | Primary language |
| Vite + @crxjs/vite-plugin | Build & hot-reload for Chrome Extension MV3 |
| Web Speech API | Speech recognition (browser-native, no key needed) |
| Google Translate (public) | EN → VI translation (no key needed) |

## License

MIT
