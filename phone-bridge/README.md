# Jarvis phone bridge

Lets Jarvis use real apps (Grab, Uber, Bolt, Uber Eats...) on a spare phone, so "book me a Grab to the airport" really books it. Jarvis works the app, stops on the price screen, and books only after you say yes (or tap Approve). The server blocks any tap on a book, confirm or pay button until then.

## Why a real phone, not an emulator
Uber and Grab check the device with Google Play Integrity; emulators fail it, so the apps refuse to run or the account gets flagged. A real, unrooted phone passes.

## Android (recommended)
1. On the spare phone: sign in to Grab / Uber / Bolt, set your payment method, and allow location.
2. Settings > About phone > tap Build number 7 times. Then Developer options: turn on **USB debugging** and **Stay awake** (while charging). Remove the screen lock, or Jarvis can't wake it.
3. On a computer that stays on (or a Raspberry Pi): install Android platform-tools (`adb`) and Node 20+. Plug the phone in and accept the "Allow USB debugging" prompt. `adb devices` should list it.
4. Run:
   ```
   JARVIS_URL=https://<your-jarvis-server> JARVIS_TOKEN=<your token> node jarvis-phone.mjs
   ```
   Jarvis now offers "do it on the phone" for rides and orders.

Wireless instead of USB: Developer options > Wireless debugging > `adb pair` then `adb connect <ip:port>`, with the computer on the same Wi-Fi.

## iPhone (experimental)
iPhones can only be driven from a Mac with Xcode running WebDriverAgent (for example through Appium). Start WebDriverAgent on the phone, then run with `PLATFORM=ios WDA_URL=http://localhost:8100`.

## Safety
- One action at a time, chosen by the server; the bridge never decides anything.
- Booking and payment taps need your approval of the exact price, through Jarvis or a text.
- It never types passwords or codes, adds cards, or changes payment methods. If the app asks for a login, it stops and tells you.
- Automating your own account may break the app's terms; it runs at a human pace from your own phone, but the risk is not zero.
