# Voice assistant

Like Alexa, on the wall. Ask a question, switch lights and devices, or ask how things are:

- “Turn on the kitchen light” · “Close the living room shutters” · “Start the robot”
- “Is the front door open?” · “What's the temperature upstairs?” · “Which lights are on?”
- “Add eggs and milk to the shopping list” (the family list in the app)
- “Show the calendar” (the screen switches page)
- With an AI agent in Home Assistant: any question at all (“How far away is the moon?”)

Home Assistant's own voice system (**Assist**) does the listening, understanding and talking. The app is the ears,
the mouth and the screen: it streams the microphone to Home Assistant through the app server (the token stays on
the server), shows what was heard and the answer, and plays the spoken answer on the frame's speaker.
No recordings or transcripts are kept. Only changes in the app (like a shopping list item) go in the 📜 Log.

## Turn it on

**🔑 → 🎙 Assistant** (parents):

| Setting | What it does |
|---|---|
| **Assistant on** | A 🎙 button in the bottom corner of every screen. Off = no button, no microphone, nothing runs |
| **Name on screen** | What it is called on screen (“Jarvis”, “Professor”…). The spoken wake word is set in Home Assistant |
| **Which voice assistant answers** | One of Home Assistant's voice assistants (Settings → Voice assistants), or its preferred one. The line below it shows what that one uses: speech to text, the agent, the voice, the wake word |
| **Listening mode** | Screens with a microphone listen for the wake word all the time, like an Alexa. Needs a wake word engine in Home Assistant (below) |
| **Stop listening at night** | No listening during the 🌙 Night & bedtime hours |
| **Say the answers out loud** | Spoken answers (Home Assistant's text-to-speech). Typed questions get spoken answers only with **Also say typed answers out loud** |
| **Listen again when it asks something back** | When the answer is a question (“Which light?”), it listens again straight away |
| **Kids can use it too** | Off = the button is hidden on kids' profiles. A voice isn't PIN-checked, so anything exposed to Assist can be switched by whoever speaks |
| **This screen joins listening mode** | Kept per screen: turn it off on laptops and phones so only the frame listens |

**🎙 Try it** starts listening. **📖 How to set up Home Assistant** opens this page.

## Using it

- **Tap 🎙** and speak. It stops by itself when you stop talking (or tap again).
- **Say the wake word** (listening mode): a small green dot on the button means it is listening for it. You hear a
  little rising chime when it wakes.
- **Hold 🎙** (or tap the panel's box) to **type** instead, for a noisy room or a sleeping baby.
- **Tap 🎙 while it talks** to stop it. ✕ closes the panel.
- The **Voice assistant** card (✎ Design → add a card) is a big talk button with the last answer and example
  questions, for a page of its own.

## Set up Home Assistant

Needs Home Assistant connected in 🔑 → 🔌 Connections. Then in Home Assistant:

1. **Settings → Voice assistants**: open the assistant you want (or **Add assistant**).
2. **Conversation agent** (the brain):
   - **Home Assistant** (built in, free, local): devices, their state, timers. Not general questions.
   - An **AI agent** for anything else: add the **Anthropic** (Claude), **OpenAI**, **Google Generative AI** or
     **Ollama** (local) integration, pick it here, and allow it to **control Home Assistant**. Turn on
     **Prefer handling commands locally** so “turn on the light” stays fast and free.
3. **Speech-to-text** and **Text-to-speech**: **Home Assistant Cloud** (paid, fast, easy), or local: the
   **Whisper** (or the quicker **Speech-to-Phrase**, devices only) and **Piper** apps (Settings → Apps).
   Whisper on a small machine can take a few seconds per question.
4. **Expose** the devices it may use: Settings → Voice assistants → **Expose**.
5. For **listening mode**, a wake word: Settings → Apps → **openWakeWord** → Install → Start; then Settings →
   Devices & services → Discovered → openWakeWord → Configure. Back in your voice assistant: ⋮ (top right) →
   **Add streaming wake word** → engine **openwakeword**, wake word **alexa** (or *hey jarvis*, *ok nabu*,
   *hey mycroft*) → Update.

## The frame

- The microphone needs the app on **https** (`https://<nas>:8443/`, see [Setup](setup.md)). On http only typing works.
- The frame has no microphone of its own: plug a USB microphone into the USB-A port (see the kiosk notes:
  plug it in after the frame has started, and use Wi-Fi adb, not the USB cable).
- Answers play at the 🔊 Sound volume (quieter at night if set).
- When a voice note is being recorded, the assistant lets go of the microphone and comes back afterwards.
- Listening mode streams the microphone to Home Assistant all the time (about 32 KB a second on your home network).
  Turn it off per screen, or at night, if you prefer.

## When it doesn't work

| What you see | Why, and what to do |
|---|---|
| The button is faded | Home Assistant isn't connected (🔌 Connections) |
| “The microphone needs the app on https” | Open the https address on that screen |
| “No wake word set up” | Add a streaming wake word to the voice assistant (step 5) |
| “Sorry, I didn't catch that” | Nothing was understood: speak closer, check the mic level in a voice note |
| It answers but stays silent | Text-to-speech missing in that voice assistant, or **Say the answers out loud** is off, or the frame volume is 0 |
| It can't do general questions | The built-in agent only knows devices: pick an AI agent (step 2) |
| The demo (`?mock`) | It pretends to hear a few questions and answers about the demo house with the browser's own voice |
