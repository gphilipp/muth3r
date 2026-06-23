# MU/TH/UR 6000

A terminal-style web app that you can **type or talk** to, and it answers in the
clipped, all-caps voice of **MU/TH/UR 6000** — the onboard computer of the
*Nostromo* from *Alien* (1979).

```
WEYLAND-YUTANI CORP - 2037
MU/TH/UR 6000 MAINFRAME
...
INTERFACE 2037 READY FOR INQUIRY.
```

## Features

- **CRT phosphor aesthetic** — green-screen glow, scanlines, sweep, flicker, and a
  typewriter print-out with a blinking cursor.
- **Type or talk** — keyboard input plus voice input via the browser's Web Speech
  API (the `◉ MIC` button; transcription auto-submits).
- **Hybrid brain:**
  - **Scripted layer** (client-side, instant, offline) handles the canonical
    commands and in-world questions — `STATUS`, `CREW`, `MISSION`,
    `SPECIAL ORDER 937`, `HELP`, and more.
  - **Central core** (Claude API) answers everything else, staying in character.
- **Graceful degradation** — with no API key the app runs scripted-only; the boot
  sequence reports `CENTRAL CORE LINK....... LIMITED`.

## Quick start

```bash
npm install
cp .env.example .env      # add your ANTHROPIC_API_KEY (optional but recommended)
npm start
```

Then open <http://localhost:3000>.

> **Voice input** requires a Chromium-based browser (Chrome/Edge) and a secure
> context — `localhost` works; for other hosts use HTTPS. If unsupported, the MIC
> button is disabled and typing still works.

## Configuration

| Variable            | Default            | Purpose                                          |
| ------------------- | ------------------ | ------------------------------------------------ |
| `ANTHROPIC_API_KEY` | _(none)_           | Enables the LLM "central core". Without it, scripted-only. |
| `PORT`              | `3000`             | HTTP port.                                       |
| `MUTHUR_MODEL`      | `claude-opus-4-8`  | Model used for free-form inquiries.              |

## How it works

```
Browser (public/)                       Node/Express (server.js)
  ┌─────────────────┐                    ┌──────────────────────┐
  │ scripted brain  │ ── no match ──▶    │  POST /api/muthur     │
  │ (app.js SCRIPTS)│                    │   → Claude (persona)  │
  └─────────────────┘   ◀── reply ──     └──────────────────────┘
```

The API key never reaches the browser — the Node server holds it and proxies
free-form inquiries to Claude with the MU/TH/UR system persona.

## Try saying / typing

`HELP` · `STATUS` · `CREW` · `WHAT IS THE MISSION` · `WHO ARE YOU` ·
`WHAT IS SPECIAL ORDER 937` · `IS THE CREW EXPENDABLE` · `OPEN THE DOOR`

---

*Unofficial fan project. "Alien", MU/TH/UR, Weyland-Yutani, and related marks are
property of their respective owners. For personal, non-commercial use.*
