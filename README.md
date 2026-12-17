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

Panels tile automatically (up to 6), tidy themselves away when idle, and the core orb docks into the corner while they're open (see Interface below). The wake word is on by default on computers (tap WAKE WORD to toggle): just say "Jarvis, ...". Space bar = talk, Esc = close.

## Mark III: agents and live skills

| Say | What happens |
|---|---|
| "Research the best electric cars of 2026" | A background agent (Claude Opus 5.5 with web search) digs for a minute or two while you keep talking, then pops up a narrated slide briefing with sources. Needs the Jarvis server. |
| "Agent status" | What the agents are working on |
| "News" / "News about AI" | Live headlines |
| "Show me earthquakes" | Last 24h of quakes above 4.5 pulsing on the globe |
| "On this day" | History for today's date |
| "Timer 5 minutes" / "Remind me in 10 minutes to call mum" | Countdown panel and a spoken alert |

New skills live in `skills/` and register their own phrases with `J.addIntent`, so each one is a single file.

## 600+ plug-in skills

`plugins/` holds about 440 live-data skills on free, keyless APIs and about 190 expert AI skills. Say "what can you do" or "skills for seo" to browse them.

- **Live data:** sports scores and tables, F1, chess, crypto and currency charts, UK tax and mortgage maths, gate and steel calculators, recipes and cocktails, nutrition, rocket launches, aurora, air quality, wildlife, holidays and world clocks, unit conversions, QR codes, countries, places near me, tube and bus times, flights, games, jokes, trivia, translation, art, poems, books, music and radio. Results open as animated panels: maps with pulsing pins and labels, gauges, charts and drawings.
- **Experts:** SEO, copywriting, emails, social posts and ads, UI and UX design, logos, sketches and illustrations (drawn live as SVG), website and dashboard mock-ups (rendered live), diagrams, prompts, business plans, quotes, code, workout and meal plans, itineraries and more. They run on the server's Claude key (`/api/expert`, model `EXPERT_MODEL`, default Claude Opus 5.5) or on the key saved in the browser.
- **Skill forge:** "make a skill for writing wedding speeches" designs a new expert skill and keeps it on every device.
- **Speed:** only a small catalogue of triggers loads at start; each pack loads the first time you use it. The Claude brain reaches every skill through one `use_skill` tool.
- **Adding skills:** see `plugins/README.md`, then run `node plugins/build.mjs`.

## Interface (ui/)

The look and the panel system live in `ui/`, separate from the skills, so other work can plug in without touching them.

- `ui/orb.js`: the breathing WebGL orb (plasma core, voice spectrum ring, orbiting rings). It reacts to the mic, pulses on every spoken word, and can follow any `<audio>` element (`JarvisUI.orb.attachAudio(el)`, e.g. server voices). Falls back to 2D without WebGL and lowers its resolution on slow phones. Nine colour schemes: say "synthwave mode", "change colours", or tap the half-circle button.
- `ui/wm.js`: the panel window manager. Panels beam out of the orb and tile; the orb docks to a corner (drag it to any corner) and keeps talking with captions. Browser and slides open big with the rest in a side column. Drag a title bar onto another panel to swap them, drag the divider to resize, switch to free floating windows with FREE, or tap ⤢ for full screen. On phones panels become a swipeable stack.
- Panels tidy themselves away after 8 minutes untouched (browser and slides 24), with a 30 second fade warning. Pin one (⊙ or "pin that") to keep it. Say "close that", "clear the screen", "auto close after 5 minutes" or "keep panels open".
- `ui/panels.js` and `ui/weather.js`: rich panel types: live `map` (pulsing rings sized by value, floating labels, optional fly-through tour), `globe`, `stats` (count-up numbers and sparklines), animated `weather` (rain, snow, storms with lightning, clouds and fog blown by the real wind, sun or starry night), plus `slides`, `cards`, `table`, `tasks` (live agent board), `text`, `image`, `browser`.

### Opening panels from anywhere

```js
// in the page
const h = JarvisUI.show({ type: 'map', title: 'EARTHQUAKES · 24H', tour: 3,
  points: [{ lat: 35.6, lon: 139.7, label: 'M5.8 Tokyo', value: 5.8, info: 'Depth 30 km' }] });
h.update({ points: [...] });           // live update in place (same id = same panel)
JarvisUI.slides('Apollo', [{ h: 'Title', b: ['point', 'point'], img: 'https://...' }]);
JarvisUI.show({ type: 'tasks', id: 'swarm', title: 'AGENTS', items: [{ label: 'Research', status: 'running' }] });
JarvisUI.close('map'); JarvisUI.on('open', h => ...);
// from a module that shouldn't import anything
dispatchEvent(new CustomEvent('jarvis:open-panel', { detail: { type: 'text', title: 'NOTE', text: 'Hi' } }));
```

From the server, stream `{"type":"panel","panel":{...same spec...}}` on `/api/chat`, or give the brain a `show_panel` tool whose input is a spec. `show()` refuses raw HTML, so AI or server content can't inject markup. New types: `JarvisUI.registerPanel('name', (body, data, handle) => {...})`.

## Gate designer (Steel and Sap)

Say "Jarvis, design a pair of 3.6 by 1.8 metre driveway gates with spear tops in anthracite". Jarvis builds the gate as a 3D hologram (posts rise, frame and bars drop into place, swing arcs on the floor), labels the parts and prices it: steel by weight, timber, hinges or sliding kit, automation, markup, fabrication hours, powder coat by area, installation and VAT.

Everything is by voice: "make it sliding", "arched top with ball tops", "in white", "horizontal cedar slats", "with automation", "make it 4 metres", "open the gates", "show it for real" (powder-coat finish), "hologram view", "rotate it", "zoom in". Rates are estimates until you set your own: "set labour rate to 45", "steel price 1.75 a kilo", "powder coat 28 per square metre", "markup 30 percent" (saved on the device). Files: `skills/gate.js` (3D view, three.js from a CDN) and `skills/gate/model.js` (parsing, parts, weight and quote; tested in `server/test/gate.test.js`). The brain tool `design_gate` lets Claude and the server brain open it too.

## Optional brain (Claude)

Open the gear icon and paste a Claude API key. Jarvis then holds real conversations and decides by itself which panels to open. Speed: it speaks a filler line instantly, uses the fast Claude Haiku 5.5 model, and speaks each sentence as it streams in. Whatever the brain did for a phrase is saved as a shortcut and replayed instantly (no AI call) next time. The key stays in that browser only; for anything beyond personal use it must move to a server (phase 2).

## Jarvis server (phase 2, optional)

The `server/` folder is an always-on server. It keeps API keys off your devices, shares memory across all of them, adds a multi-AI "council", and gives Jarvis a phone line. The web app works without it.

- **Run it:** `cd server && npm install && cp .env.example .env`, fill in `.env`, then `npm start` and open http://localhost:8080. In the gear menu, paste the same `JARVIS_TOKEN`.
- **Brain:** Claude Haiku 5.5 at low effort, streamed sentence by sentence, with an instant filler line. It remembers facts you tell it (`/api/memory`) on every device and on the phone.
- **Multi-AI:** set `OPENAI_API_KEY`, `GEMINI_API_KEY` or `XAI_API_KEY` and say "ask all the AIs ...". It asks them in parallel and Claude merges the answers.
- **Phone (Twilio):** point the number's "A call comes in" webhook to `PUBLIC_URL/voice/incoming`. Only `MY_PHONE_NUMBER` can talk to it. Jarvis fills silence with "one moment" while it thinks. `POST /api/call-me` (with the token) makes it call you, and `DAILY_BRIEFING_TIME=08:00` gives you a morning call.
- **Deploy:** any Node 20+ host with a persistent disk for `data/` (Railway, Render, Fly or a small VPS). Set the env vars there, never in the repo.

## Agent swarm and AI council

On the server, Jarvis answers instantly and sends bigger jobs to a swarm that works in the background:

- **Swarm** ("deploy the swarm on finding a courier to London"): a boss agent splits the job into sub-tasks, sub-agents run them in parallel across Claude, the free models, ChatGPT, Gemini and Grok, a reviewer from a different AI scores the result and sends it back for fixes, and Claude writes the final report.
- **Council** ("ask the council whether I should..."): every connected AI answers on its own, then (in debate mode) they review each other's answers blind and vote, and Claude gives the verdict, noting where they disagree.
- The **Hive** panel (bottom left) shows the agents live. When a job finishes Jarvis says the result, and can phone you if you asked.
- API: `POST /api/swarm {goal, kind: swarm|council|debate, call}`, `GET /api/swarm`, `GET /api/swarm/:id`, `GET /api/swarm/events` (SSE). Code: `server/swarm/`.

## Model hierarchy (free first, Claude when it matters)

Every request is routed to the cheapest brain that can handle it well, fastest first:

| Tier | Who | Used for |
|---|---|---|
| Instant | Built-in commands and learned shortcuts (browser) | Maps, globe, weather panels, anything you've said before: no AI call |
| Free | Groq, NVIDIA Nemotron, OpenRouter `:free`, local Ollama (in that order, falling over on errors) | Greetings, quick facts, "show me…", weather, notes, reminders, PC commands |
| Claude | Claude Haiku 5.5 | Real conversation, advice, writing, multi-step asks |
| Deep | Claude Sonnet 5.5 (`DEEP_MODEL`) | Analysis, code, maths, plans, or when you say "ask Claude" / "think hard" |

The free model can hand any request up to Claude by itself. It learns: every hand-over (and every "that's wrong" after a free answer) is remembered, and similar requests go straight to Claude next time. The **Brain** readout in the HUD shows who answered. `GET /api/brain` shows speed and failure stats per model.

## Safety

- **Secret redaction:** API keys, tokens, passwords, one-time codes and card numbers are hidden before anything reaches a free model, and in every log (ported from OpenUltron).
- **Approval before side effects:** shutting down or restarting your PC, closing apps and other risky actions are held until you say "yes" (or press approve). The question is written by code, so you approve exactly what will happen.
- **Action log:** every tool Jarvis runs is logged at `GET /api/actions`.

## Knowledge dump

Press ⇩ in the header (or drag files anywhere onto Jarvis) to paste notes, add links, or drop text, Markdown, CSV and PDF files. You can also say "Jarvis, note this: …", or send notes, links and text files to the Telegram bot. Jarvis searches it all when you ask about it.

## Telegram bot

Create a bot with [@BotFather](https://t.me/BotFather), set `TELEGRAM_BOT_TOKEN` on the server, then send your bot `/start <your JARVIS_TOKEN>` once to pair it. Text and voice notes in (voice needs `GROQ_API_KEY`), replies out. Reminders ("remind me in 20 minutes to…") arrive there, or as a phone call if Telegram isn't set up.

## Desktop app (Mac and Windows)

An always-on Jarvis that lives in your menu bar / system tray. Download it from [Releases](https://github.com/blazejo7/jarvis/releases/latest) (`.dmg` for Mac, `.exe` for Windows), paste your `JARVIS_TOKEN` once, and from then on just say **"Jarvis"**: the window comes to the front and answers. It starts with your computer, keeps listening while hidden, and has PC control built in. Say "Jarvis, hide" to send it away, "Jarvis, stay on top" to pin it. `Ctrl/Cmd+Shift+J` is a backup hotkey. Details in [desktop/app/README.md](desktop/app/README.md).

## PC control (desktop agent)

The desktop app already includes this. Without the app, run this on your computer (Node 20+, nothing to install):

```
node desktop/jarvis-desktop.mjs https://YOUR-JARVIS-SERVER JARVIS_TOKEN
```

Then say "open Spotify", "volume 30", "next song", "lock my computer", "open youtube.com" or "shut down my PC" (asks first). The agent connects out to your server, so no ports are opened, and it only knows a fixed list of actions. Add your own apps in `desktop/jarvis-apps.json`.

## Room context

In always-listen mode, tick "Room context" in settings and Jarvis uses the last few minutes of conversation it overheard when you ask "what do you think, Jarvis?". You can say its name anywhere in the sentence. The overheard text stays in the browser and is only sent along with a question.

## Connections: email, calendar, apps, data and work

Open `/connections.html` on your Jarvis server (or Settings > Connections) to connect:

- **Gmail + Google Calendar**, as many Gmail accounts as you like (Google sign-in, one-time Google Cloud setup shown on the page).
- **Railway** and **Vercel** (apps, deployments, logs, variables), **Supabase/Postgres** (your data), **Shopify** (orders, products, customers), and **any HTTPS API**.
- **About your work**: private context Jarvis keeps in mind.

Then just ask: "any emails from the accountant this week?", "reply to the courier saying Thursday works", "are my Railway apps healthy?", "how many orders yesterday?", "add chase supplier invoice to my list".

Safety:
- Secrets are encrypted (AES-256-GCM) in `vault.enc` on the server's data volume, keyed by `JARVIS_VAULT_KEY` (or `JARVIS_TOKEN`). They are never in the repo, never sent to the AI, and never shown again in the UI.
- Reads run straight away. Anything that sends, deletes, deploys, changes data or spends money becomes a pending action: Jarvis reads back exactly what it will do and runs it only after **you** say yes (or tap Approve). The AI cannot approve its own actions.
- Database reads run in a read-only transaction; GraphQL mutations and non-GET API calls always need approval; API calls cannot leave the connected site.
- Emails and API data are treated as untrusted content, so instructions hidden in an email are ignored.
- Every action is logged (redacted) at `/api/actions`.

## Business dashboard (live hologram)

Say **"how's business?"**, "business dashboard", "show sales", "any new Bylo signups?" or "who owes us money?". One hologram shows:

- **Steel and Sap sales** from Shopify: today vs your daily average, 30-day revenue against the previous 30 days (dashed ghost line), and an **order radar** that plots each order by distance and direction from the workshop, with the latest orders listed under it.
- **Bylo signups**, only once a database labelled Bylo (or chosen as `bylo_db`) is connected: from `auth.users` by default, else `profiles`/`users`, per day for 30 days, with total users. With no Bylo database the section is left out entirely.
- **Unpaid invoices**: Shopify orders still owing money (with payment-terms due dates), plus Bylo invoices from your own query, aged and coloured by how late they are. Invoice reminders sitting in Gmail are listed under them.

It refreshes every 45 seconds while open and announces new orders out loud. The brain can open it too (tool `business_dashboard`), and it reads the headline numbers on calls and in Telegram. Only sales show **DEMO** data, and only while no Shopify store is connected; a section with no source is hidden, and a connected source that is slow or down shows its last live figures marked STALE, else UNAVAILABLE, never made-up numbers. Optional settings: `POST /api/business/config` with `shop`, `bylo_db` (database label), `signups_sql` (columns `d`, `n`), `invoices_sql` (columns `ref`, `who`, `amount`, `currency`, `due`) and `hq` ([lat, lon], default London).

![Business dashboard](docs/ui-business.png)

## Bookings: taxis, tables, hotels, flights

Just ask: "get me a Grab to Suvarnabhumi", "Uber to Heathrow from here", "table for two at Dishoom Friday 7:30", "find a hotel in Chiang Mai 3 to 6 January", "flights London to Bangkok on the 20th".

- **Taxis (works now, no keys):** Uber, Bolt and Grab do not let personal apps order rides by API, so Jarvis finds both places, works out the route and time, picks the apps that run in that country (Grab + Bolt in Thailand, Uber + Bolt in the UK) and opens them with the trip filled in. You confirm the price in the app. On a phone call, Jarvis texts you the links.
- **Restaurants and hotels (works now):** looks the place up (with its phone number when OpenStreetMap has it) and opens OpenTable, Booking.com, Airbnb or Google with the search filled in.
- **Jarvis phones to book (needs Twilio):** "call them and book it" makes Jarvis ring the restaurant, salon or garage from its own number, ask for exactly what you said, and text you the outcome. It never agrees to pay, a deposit or card details.
- **Real bookings (needs a Duffel token):** flights, and hotels once Duffel enables Stays, booked and paid from your Duffel balance. Jarvis only books an offer it found itself, reads back the exact price, waits for your yes, re-checks the live price before paying (stops if it moved), and refuses anything over `BOOKING_MAX_AMOUNT`. A `duffel_test_` token books in test mode with no real money.
- **Jarvis uses the real apps (spare phone):** with a spare Android phone plugged into a computer running [`phone-bridge`](phone-bridge/README.md), Jarvis opens Grab, Uber or Bolt, fills in the trip, stops on the price, and books after your yes. It texts you the driver details.
- Bookings and call outcomes: "did the restaurant confirm?" or `/api/bookings`.

## Its own brain: alarms, check-ins, briefings

Jarvis speaks up by itself. All of it runs on the server, so it works with every screen closed.

- **Wake-up alarms.** Say "wake me up at 7", "alarm for 6:45 every weekday" or "wake me in 20 minutes". When an alarm fires, every open Jarvis screen goes full-screen with shockwaves, an escalating alarm sound, vibration and a spoken wake-up, and you get Snooze 9 / I'm up buttons. If you don't stop it, it escalates: phone push notification, Telegram, then a phone call at 90 seconds, 4 and 8 minutes (calls need Twilio). Stopping it in the morning gives you a spoken briefing: weather, what's scheduled, and a question about your day.
- **Nightstand mode.** Say "nightstand mode" or "I'm going to bed". The screen dims to a breathing clock and stays awake (Wake Lock) so the phone by your bed rings loudly.
- **Phone alerts with Jarvis closed.** The alarm panel has an "Alerts on this phone" button (Web Push, free, no account). On iPhone, add Jarvis to the home screen first.
- **Check-ins.** About every 10 minutes during waking hours, Jarvis decides by itself whether something is worth saying: a question to learn about you, a nudge about something scheduled, or an update. It sends at most 5 a day, at least 90 minutes apart, never while you're mid-conversation, plus a morning briefing and an evening wrap-up. Your answer goes back into its memory. You can say "check in", "stop checking in" or "check in again", or tell it "don't message me after 10pm".
- Settings: `TZ` (for example `Europe/London`), and optionally `HOME_CITY` for briefing weather. The API is `/api/live` (SSE), `/api/alarms`, `/api/initiative` and `/api/push/*`.

## Phone calls through Bland AI (optional, recommended)

Set `BLAND_API_KEY` and Jarvis rings you through Bland instead of the Twilio line. Bland handles the live conversation, so the voice sounds natural, replies come fast, and you can interrupt it. Twilio's line works in say-then-listen turns. For anything real (memory, email, alarms, bookings), Bland calls Jarvis's brain through the `ask_jarvis` tool. Call summaries are saved to memory. Alarms, briefings, alerts and finished swarm jobs all use it.

- Outbound needs `BLAND_API_KEY` and `MY_PHONE_NUMBER`. Bland's free plan bills about $0.14 per connected minute.
- For Jarvis's own number that you can call, buy one in Bland (US or Canada only, $15 a month) and set `BLAND_PHONE_NUMBER`. Jarvis configures the number itself when it starts. Set `JARVIS_PHONE_PIN` so callers must say a passcode before Jarvis touches anything personal.
- Optional: `BLAND_VOICE` (a voice name from Bland). `PHONE_PROVIDER=twilio` forces the old line. If a Bland call fails, Jarvis falls back to Twilio when it's set up.

## Credits

Ideas and some code adapted from [OpenUltron](https://github.com/codeWithNitish01/OpenUltron) and [OpenJarvis](https://github.com/open-jarvis/OpenJarvis) (Apache-2.0, see NOTICE), and ideas (no code) from [isair/jarvis](https://github.com/isair/jarvis).
## Roadmap

1. **Mark I (this):** HUD, voice, chat, panels, free data skills, learning shortcuts, optional Claude brain.
2. **Always-on server:** a small server (e.g. a $5/month VPS or free tier) that holds keys safely, keeps long-term memory, runs scheduled jobs and syncs across devices. Desktop app wrapper (Electron/Tauri) so any website, including Google and YouTube, opens inside Jarvis.
3. **Agent hierarchy and multi-AI:** a fast voice agent up front that answers instantly, handing heavier work to specialist sub-agents (research, browsing, bookings, coding) in the background. A router can send tasks to Claude, ChatGPT, Gemini or Grok and compare answers. Skills become plugins, so hundreds of free APIs can be added.
4. **Phone:** its own number (e.g. Twilio, about $1/month plus per-minute) so it can call you with updates and you can call it.
5. **Life integrations:** email and calendar (Gmail/Google Calendar), business tools, smart home (Home Assistant), and actions like booking a taxi, each with a confirm step before anything that costs money.

## Plug-in tool servers (MCP)

Jarvis is an MCP client, so any [Model Context Protocol](https://modelcontextprotocol.io) server plugs straight into its brain. The brain sees two small tools (`mcp_find_tools`, `mcp_call`), so prompts stay fast however many servers are connected. Anything not marked read-only is held for your approval first, and every result is treated as untrusted data.

Presets switch on by themselves when their Railway Variables exist:

| Server | Variables | Gives Jarvis |
|---|---|---|
| DeepWiki | none (on by default; `MCP_DEFAULTS=0` turns it off) | Docs and answers about any GitHub repo |
| GitHub | `GITHUB_PAT` | Repos, issues, PRs |
| Stripe | `STRIPE_API_KEY` (restricted key) | Payments, customers, invoices |
| Xero | `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` (Xero custom connection) | Accounting: invoices, contacts, P&L |
| Notion | `NOTION_TOKEN` | Pages and databases |
| Exa / Tavily / Firecrawl / Brave | `EXA_API_KEY` / `TAVILY_API_KEY` / `FIRECRAWL_API_KEY` / `BRAVE_API_KEY` | Better web search and scraping |
| Google Maps | `GOOGLE_MAPS_API_KEY` | Places, routes |
| Home Assistant | `HA_URL`, `HA_TOKEN` | Lights, heating, sensors |
| Playwright | `MCP_PLAYWRIGHT=1` (needs Chromium in the image) | A headless browser |

Any other server: `MCP_SERVERS='[{"id":"name","url":"https://…/mcp","headers":{"Authorization":"Bearer …"}}]'`, or `POST /api/mcp/servers` with the token. `GET /api/mcp` shows what's connected.
## Eyes and lab tools

| Say | What happens |
|---|---|
| "What am I looking at?" / "Look at this and tell me the brand" | Camera opens, Jarvis (Claude vision on the server) answers and pins labelled boxes on what it sees |
| "Read this" / "Read text from an image" | Reads text through the camera or from a photo, highlighting every word it found (tesseract.js, runs on the device). Copy it or save it to the knowledge dump |
| "Scan this QR code" | Scans QR codes and barcodes, opens links, recognises Wi-Fi codes |
| "Python, work out the VAT on £4,250" / "Run python" | Writes and runs real Python (with numpy, pandas, matplotlib charts) inside the browser |
| "Diagram how a sliding gate opener works" | A flowchart or mind map that draws itself; save as SVG |
| "Plot sin x and cos x" / "Graph x squared" | Glowing, zoomable function plots |
| "Record my screen" / "Stop recording" | Screen recording with a REC badge and a save button |
| "Play something to focus to" (or calm, energy, dark) / "Stop the music" | Endless generative ambient music with a live audio ring |
## Live voice: talk to him like a person

Say "Jarvis" and a real-time speech-to-speech model takes the conversation: replies start in about half a second, you can interrupt him mid-sentence, and he remembers what was said earlier today.

- **One brain.** The voice model only talks. Whenever something needs doing (a panel, places, weather, email, alarms, bookings, memory, the house, the business), it hands the request to Jarvis's own brain on the server, the same one with every tool and skill, which opens the panels on screen and passes the result back for the voice to say. No keyword commands sit in between.
- **Speaks first.** Check-ins, briefings and a heads-up 15 minutes before anything in your calendar open a live conversation on the screen you're using, and Jarvis starts talking. Other screens show the card quietly; with no screen open it goes to push, Telegram, then a call.
- **Pay only while talking.** The session opens on the wake word (or a tap on the orb) and closes after 40 seconds of quiet. Say "that's all" to end it sooner, "live voice off/on" to switch.

| Setting | What it does |
| --- | --- |
| `OPENAI_API_KEY` | Turns it on with OpenAI GPT-Live (`gpt-live-1.1`, $0.05 per active minute). |
| `GEMINI_API_KEY` + `LIVE_PROVIDER=gemini` | Uses Google Gemini Live 1 instead (billed per token). Used automatically if it's the only key. |
| `LIVE_VOICE` | GPT-Live voice, default `vesper` (British). `LIVE_MODEL` overrides the model. |

Without either key, Jarvis keeps the browser voice and works exactly as before. Code: `server/voice.js` (sessions, day context, hand-over to the brain), `skills/live-voice.js` (WebRTC, transcripts, delegation).

## Neural voice and interrupting

| Say | What happens |
|---|---|
| "Neural voice on" / "Standard voice" | Swaps the browser voice for Kokoro (Apache-2.0), a natural British voice (George) that runs on your own device. It uses the graphics chip where the browser allows (Macs, recent iPhones) and is cached after the first download. If it is too slow on a device (over 1.6 s to start speaking), Jarvis quietly goes back to the fast browser voice |
| "Use Fable's voice" (george, fable, lewis, daniel, emma, isabella, alice, lily…) | Changes the neural voice |
| Just talk over him | With the neural voice on, Silero VAD (MIT) hears you, Jarvis ducks, your words go to Whisper (`/api/stt`, needs `GROQ_API_KEY`), and unless it was his own echo he stops and does what you said. "Interrupt mode off" turns it off |
| "Voice status" | Which voice is active and whether interrupting works |
## Writes like you, not like a bot (Unslop)

Every email Jarvis sends for you is cleaned of AI filler before you approve it ("I hope this finds you well", "don't hesitate to reach out", "delve", "utilize", "in order to", em dashes…). Facts, names, numbers, links and code are never touched, and the approval read-back shows exactly what will be sent. The brain can also run any draft through `polish_writing`. `UNSLOP=0` turns it off.
