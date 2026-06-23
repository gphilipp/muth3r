"use strict";

const log = document.getElementById("log");
const form = document.getElementById("prompt-form");
const input = document.getElementById("input");
const micBtn = document.getElementById("mic");

// Conversation history sent to the LLM fallback. Scripted exchanges are not
// pushed here, so the model context stays focused on free-form dialogue.
const history = [];

let busy = false;
let llmOnline = false;

/* ------------------------------------------------------------------ *
 * Scripted "brain" — instant, offline, in-character responses to the
 * canonical commands and questions. Anything unmatched falls through
 * to the Claude-backed core (/api/muthur).
 * ------------------------------------------------------------------ */

const SCRIPTS = [
  {
    test: /\b(help|commands|menu|\?)\b/i,
    reply: () =>
      "AVAILABLE INQUIRIES:\n  STATUS        - SHIP SYSTEMS REPORT\n  CREW          - PERSONNEL MANIFEST\n  MISSION       - MISSION PARAMETERS\n  NAVIGATION    - CURRENT HEADING\n  SCIENCE       - SCIENCE DIVISION\n  TIME          - SHIP CHRONOMETER\n  WHO ARE YOU   - UNIT DESIGNATION\nALL OTHER INQUIRIES ROUTED TO CENTRAL CORE.",
  },
  {
    test: /\b(who are you|what are you|your name|identify)\b/i,
    reply: () =>
      "MU/TH/UR 6000. CENTRAL COMPUTER, USCSS NOSTROMO.\nWEYLAND-YUTANI CORP. AT YOUR SERVICE, OPERATOR.",
  },
  {
    test: /\b(status|systems?|report|diagnostic)\b/i,
    reply: () =>
      "ALL SYSTEMS NOMINAL.\n  LIFE SUPPORT......... ONLINE\n  NAVIGATION........... ONLINE\n  HYPERSLEEP........... 7 OCCUPANTS\n  CARGO................ 20,000,000 TONS ORE\n  HULL INTEGRITY....... 100%",
  },
  {
    test: /\b(crew|personnel|manifest|who is aboard)\b/i,
    reply: () =>
      "PERSONNEL MANIFEST, USCSS NOSTROMO:\n  DALLAS    - CAPTAIN\n  KANE      - EXECUTIVE OFFICER\n  RIPLEY    - WARRANT OFFICER\n  LAMBERT   - NAVIGATOR\n  BRETT     - ENGINEERING TECH\n  PARKER    - CHIEF ENGINEER\n  ASH       - SCIENCE OFFICER",
  },
  {
    test: /\b(mission|objective|cargo|destination|where are we going)\b/i,
    reply: () =>
      "MISSION: COMMERCIAL TOW.\nHAULING REFINERY AND 20 MILLION TONS OF ORE.\nDESTINATION: SOL / EARTH.\nCREW EXPENDABLE STATUS: CLEARANCE REQUIRED.",
  },
  {
    test: /\b(special order|order 937|937)\b/i,
    reply: () =>
      "SPECIAL ORDER 937.\nACCESS RESTRICTED. SCIENCE OFFICER EYES ONLY.\nCLEARANCE DENIED, OPERATOR.",
  },
  {
    test: /\b(navigation|heading|course|location|position)\b/i,
    reply: () =>
      "CURRENT HEADING: SOL SYSTEM.\nVELOCITY NOMINAL. AUTOPILOT ENGAGED.\nESTIMATED TIME TO EARTH: 10 MONTHS.",
  },
  {
    test: /\b(science|ash|analysis|specimen|organism)\b/i,
    reply: () =>
      "SCIENCE DIVISION UNDER OFFICER ASH.\nSPECIMEN DATA: CLEARANCE REQUIRED.\nINQUIRY LOGGED.",
  },
  {
    test: /\b(self.?destruct|destruct|detonate|blow up)\b/i,
    reply: () =>
      "EMERGENCY DESTRUCT SYSTEM ARMED.\nTHE OPTION TO OVERRIDE EXPIRES IN T-MINUS 5 MINUTES.\nPROCEED WITH CAUTION, OPERATOR.",
  },
  {
    test: /\b(open|unlock).*(door|hatch|airlock|bay)\b/i,
    reply: () => "REQUEST ACKNOWLEDGED. STAND BY.\n...\nUNABLE TO COMPUTE. OVERRIDE REQUIRED.",
  },
  {
    test: /\b(time|date|chronometer|clock)\b/i,
    reply: () => "SHIP CHRONOMETER ONLINE. STARDATE LOGGED.\nALL TIMES REFERENCED TO MISSION CLOCK.",
  },
  {
    test: /\b(thank you|thanks|thx)\b/i,
    reply: () => "ACKNOWLEDGED.",
  },
  {
    test: /^(hi|hello|hey|greetings)\b/i,
    reply: () => "INTERFACE 2037 READY FOR INQUIRY.",
  },
];

function scriptedReply(query) {
  for (const s of SCRIPTS) {
    if (s.test.test(query)) return s.reply();
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Rendering — append lines and the MU/TH/UR typewriter effect.
 * ------------------------------------------------------------------ */

function appendLine(text, who) {
  const div = document.createElement("div");
  div.className = `line ${who}`;
  if (who === "user") {
    div.innerHTML = `<span class="who">&gt; </span>`;
    div.append(document.createTextNode(text));
  } else {
    div.textContent = text;
  }
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

// Print MU/TH/UR text character-by-character with a blinking cursor.
function typeOut(text) {
  return new Promise((resolve) => {
    const div = appendLine("", "muthur");
    div.classList.add("cursor");
    let i = 0;
    const speed = text.length > 220 ? 8 : 18; // faster for long blocks
    const tick = () => {
      if (i < text.length) {
        // Reveal a few chars per tick for snappier long messages.
        const step = text.length > 220 ? 3 : 1;
        div.textContent = text.slice(0, (i += step));
        log.scrollTop = log.scrollHeight;
        setTimeout(tick, speed);
      } else {
        div.textContent = text;
        div.classList.remove("cursor");
        log.scrollTop = log.scrollHeight;
        resolve();
      }
    };
    tick();
  });
}

/* ------------------------------------------------------------------ *
 * Core query handling — scripted first, Claude fallback second.
 * ------------------------------------------------------------------ */

async function ask(rawQuery) {
  const query = rawQuery.trim();
  if (!query || busy) return;

  busy = true;
  input.value = "";
  appendLine(query, "user");

  const scripted = scriptedReply(query);
  if (scripted) {
    await typeOut(scripted);
    busy = false;
    input.focus();
    return;
  }

  // Fall through to the central core (Claude).
  history.push({ role: "user", content: query });

  const working = appendLine("WORKING...", "system");

  try {
    const res = await fetch("/api/muthur", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history }),
    });
    const data = await res.json();
    working.remove();

    const reply = (data.reply || "UNABLE TO COMPUTE.").toString();
    if (res.ok) {
      history.push({ role: "assistant", content: reply });
    }
    await typeOut(reply);
  } catch (err) {
    working.remove();
    await typeOut("DATALINK FAILURE. CENTRAL CORE UNREACHABLE.\nSTAND BY.");
  } finally {
    busy = false;
    input.focus();
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  ask(input.value);
});

/* ------------------------------------------------------------------ *
 * Voice input — Web Speech API (SpeechRecognition).
 * ------------------------------------------------------------------ */

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {
  micBtn.classList.add("unavailable");
  micBtn.title = "Voice input not supported in this browser";
  micBtn.disabled = true;
} else {
  const recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.interimResults = true;
  recognition.continuous = false;

  let listening = false;

  micBtn.addEventListener("click", () => {
    if (busy) return;
    if (listening) {
      recognition.stop();
      return;
    }
    try {
      recognition.start();
    } catch {
      /* start() throws if already started; ignore */
    }
  });

  recognition.addEventListener("start", () => {
    listening = true;
    micBtn.classList.add("listening");
    micBtn.textContent = "● REC";
    input.placeholder = "LISTENING...";
  });

  recognition.addEventListener("result", (e) => {
    let transcript = "";
    for (const result of e.results) transcript += result[0].transcript;
    input.value = transcript.toUpperCase();
  });

  const reset = () => {
    listening = false;
    micBtn.classList.remove("listening");
    micBtn.textContent = "◉ MIC";
    input.placeholder = "ENTER INQUIRY";
  };

  recognition.addEventListener("error", reset);
  recognition.addEventListener("end", () => {
    reset();
    // Auto-submit whatever was transcribed.
    if (input.value.trim()) ask(input.value);
  });
}

/* ------------------------------------------------------------------ *
 * Boot sequence.
 * ------------------------------------------------------------------ */

const BOOT = [
  "WEYLAND-YUTANI CORP - 2037",
  "MU/TH/UR 6000 MAINFRAME",
  "",
  "INITIALIZING CORE.............. OK",
  "LOADING NAVIGATION............. OK",
  "LIFE SUPPORT MONITOR........... OK",
  "CRYO-SLEEP SUBSYSTEMS.......... OK",
  "",
];

async function boot() {
  for (const line of BOOT) {
    appendLine(line, "system");
    await new Promise((r) => setTimeout(r, 140));
  }

  // Check whether the LLM core is reachable.
  try {
    const res = await fetch("/api/status");
    const data = await res.json();
    llmOnline = Boolean(data.online);
  } catch {
    llmOnline = false;
  }

  appendLine(
    llmOnline ? "CENTRAL CORE LINK....... ONLINE" : "CENTRAL CORE LINK....... LIMITED",
    "system",
  );
  appendLine("", "system");
  await typeOut("INTERFACE 2037 READY FOR INQUIRY.");
  if (!llmOnline) {
    await typeOut("NOTE: ADVANCED INQUIRY OFFLINE. TYPE HELP FOR COMMANDS.");
  }
  input.focus();
}

boot();
