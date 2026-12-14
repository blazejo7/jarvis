# Jarvis, Mark I

A voice-and-chat personal assistant with an animated holographic HUD. It runs in any modern browser on a computer, laptop or phone. Everything here is free and needs no keys.

![Jarvis on desktop](docs/screenshot-desktop.png)

## Run it

- **Quickest (computer):** put `index.html` and `brain.js` in one folder, open a terminal there and run `python3 -m http.server 8000`, then open http://localhost:8000 in Chrome or Edge. The microphone only works over `localhost` or `https`.
- **Everywhere, including your phone:** open https://blazejo7.github.io/jarvis/ and use "Add to Home Screen".
- Voice input works in Chrome, Edge and Safari (not Firefox). Spoken replies work everywhere.

## Things to say

| Say | What happens |
|---|---|
| "Show me the globe" / "Show Tokyo on the globe" | 3D globe with live arcs, flies to the place |
| "Map of Bangkok" / "Satellite view of Dubai" | Tactical or satellite map panel |
| "Look up the Iron Man suit" / "Who is Elon Musk" | Research panel with image, summary, related records |
| "Overview of the Apollo program", then "next slide" | Auto-built, narrated slide briefing |
| "Pull up the browser" / "Open wikipedia.org" | Browser panel inside Jarvis |
| "Weather in London", "Bitcoin price", "100 USD to THB", "Define serendipity", "Where is the ISS" | Live data panels |
| "Crimson mode" / "Change colours" | Colour schemes: arc, crimson, gold, emerald, ultraviolet |
| "When I say morning, show me the weather in Bangkok" | Teaches it a shortcut that runs instantly next time |
| "Close the map" / "Close" | Closes one panel type or everything |
| "Call me Tony" | Changes how it addresses you |

Panels tile automatically (up to 4) and the core orb docks into the corner while they're open. Tick "Always listen" and just say "Jarvis, ...". Space bar = talk, Esc = close.

## Optional brain (Claude)

Open the gear icon and paste a Claude API key. Jarvis then holds real conversations and decides by itself which panels to open. Speed: it speaks a filler line instantly, uses the fast Claude Haiku 5.5 model, and speaks each sentence as it streams in. Whatever the brain did for a phrase is saved as a shortcut and replayed instantly (no AI call) next time. The key stays in that browser only; for anything beyond personal use it must move to a server (phase 2).

## Roadmap

1. **Mark I (this):** HUD, voice, chat, panels, free data skills, learning shortcuts, optional Claude brain.
2. **Always-on server:** a small server (e.g. a $5/month VPS or free tier) that holds keys safely, keeps long-term memory, runs scheduled jobs and syncs across devices. Desktop app wrapper (Electron/Tauri) so any website, including Google and YouTube, opens inside Jarvis.
3. **Agent hierarchy and multi-AI:** a fast voice agent up front that answers instantly, handing heavier work to specialist sub-agents (research, browsing, bookings, coding) in the background. A router can send tasks to Claude, ChatGPT, Gemini or Grok and compare answers. Skills become plugins, so hundreds of free APIs can be added.
4. **Phone:** its own number (e.g. Twilio, about $1/month plus per-minute) so it can call you with updates and you can call it.
5. **Life integrations:** email and calendar (Gmail/Google Calendar), business tools, smart home (Home Assistant), and actions like booking a taxi, each with a confirm step before anything that costs money.
