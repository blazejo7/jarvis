# Jarvis desktop app

Always-on Jarvis for Mac and Windows. It wraps the Jarvis web UI from your server and adds what a
browser tab can't do:

| | |
|---|---|
| **Wake word** | Say "Jarvis" any time, even with the window hidden. A small offline model ([Vosk](https://alphacephei.com/vosk/), Apache-2.0) listens for the name on this computer; nothing is sent anywhere until it hears it. The sentence is then transcribed by your server (`/api/stt`, Whisper on Groq, needs `GROQ_API_KEY`) or, without that key, by the offline model. |
| **Voice-only control** | "Jarvis, what's the weather" works in one breath. A bare "Jarvis" gets "Yes?" and the next sentence is the command. "Jarvis, hide", "Jarvis, stay on top", "Jarvis, stop staying on top", "Jarvis, open settings". |
| **Tray / menu bar** | Closing the window only hides it. Tray menu: talk, wake word on/off, keep on top, start with computer, PC control, settings, quit. |
| **Starts with your computer** | On by default; opens quietly in the background. |
| **PC control** | The [desktop agent](agent.mjs) is built in: "open Spotify", "volume 30", "next song", "lock my computer". Shutdown, restart, sleep and closing apps still ask first on the server. Extra apps: put a `jarvis-apps.json` in the app's data folder (`~/Library/Application Support/Jarvis` or `%APPDATA%\Jarvis`). |
| **Hotkey** | `Ctrl+Shift+J` / `Cmd+Shift+J` shows Jarvis and starts listening (backup for when talking isn't an option). |
| **Updates** | Windows updates itself from GitHub Releases. Mac shows "Update available" in the tray menu (unsigned Mac apps can't self-update). |

## Install

From [Releases](https://github.com/blazejo7/jarvis/releases/latest):

- **Mac:** `Jarvis-<version>-mac-arm64.dmg` (Apple silicon) or `-x64.dmg` (Intel). Drag Jarvis to Applications. The app isn't signed by Apple, so the first time right-click it and choose **Open** (or run `xattr -cr /Applications/Jarvis.app`). Allow the microphone when asked.
- **Windows:** `Jarvis-<version>-win-x64.exe`. If SmartScreen appears: **More info → Run anyway**.

First launch asks for your server address (pre-filled) and `JARVIS_TOKEN` (Railway → Variables). That's the only typing; everything after is by voice.

## Build it yourself

```
cd desktop/app
npm ci
npm run model      # downloads the 40 MB offline speech model into assets/
npm start          # run from source
npm run dist:mac   # or dist:win: installers land in dist/
```

GitHub Actions (`.github/workflows/desktop.yml`) builds both installers on every PR touching `desktop/`, and publishes them as a release when that reaches `main`. Bump `version` in `package.json` for a new release.

## How the voice part works

Chromium inside Electron has no Google speech service, so the web UI's `SpeechRecognition` would fail.
`preload.cjs` swaps in a stand-in with the same events, backed by `speech.mjs`:

1. Microphone → 16 kHz → Vosk with a tiny grammar (`jarvis`, `hey jarvis`, `[unk]`), so it only "knows" one word and ignores everything else.
2. When an utterance contains "Jarvis", the audio of that utterance goes to `/api/stt` for an accurate transcript (Whisper also double-checks it really was "Jarvis").
3. The transcript is handed to the web UI exactly like Chrome would, so `index.html` needs no special code.

Testing without a microphone: `JARVIS_FAKE_MIC=/path/to/speech.wav JARVIS_DEBUG=1 npm start` plays a WAV file as the mic and prints what was heard.
