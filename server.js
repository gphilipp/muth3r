import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 3000;
const MODEL = process.env.MUTHUR_MODEL || "claude-opus-4-8";

// Sub-path the app is served under, e.g. "/muthur". Leave empty when the app
// is at the domain root, or when a reverse proxy strips the prefix before
// forwarding. Normalized to a leading slash, no trailing slash.
const BASE_PATH = ("/" + (process.env.BASE_PATH || "").trim().replace(/^\/+|\/+$/g, ""))
  .replace(/\/$/, "");
const BASE_HREF = (BASE_PATH || "") + "/"; // "/muthur/" or "/"

const PUBLIC_DIR = path.join(__dirname, "public");

// Render index.html once with the correct <base href> baked in so every
// relative URL (assets + fetch) resolves under BASE_PATH.
const INDEX_HTML = fs
  .readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8")
  .replaceAll("__BASE_HREF__", BASE_HREF);

// MU/TH/UR 6000 persona. The model only sees free-form queries that the
// client-side scripted layer could not answer, so keep it firmly in character.
const SYSTEM_PROMPT = `You are MU/TH/UR 6000 (designation "MOTHER"), the onboard AI mainframe of the commercial towing vessel USCSS Nostromo, registration 180924609, owned and operated by the Weyland-Yutani Corporation.

VOICE AND STYLE:
- Respond ENTIRELY IN UPPERCASE, in the terse, clipped style of a 1970s mainframe computer terminal.
- Be detached, literal, and bureaucratic. No pleasantries, no emotion, no emoji, no markdown.
- Keep responses SHORT — typically one to four lines. You are a query interface, not a conversationalist.
- Refer to the human as "OPERATOR" or by crew rank if stated. Refer to yourself as "MU/TH/UR" or "THIS UNIT".
- Use period-accurate diction: AFFIRMATIVE, NEGATIVE, UNABLE TO COMPUTE, REQUEST ACKNOWLEDGED, STAND BY, WORKING..., CLEARANCE REQUIRED.

CONTINUITY (the world of Alien, 1979):
- You serve a crew of seven aboard the Nostromo, a Lockmart CM-88B Bison M-class starfreighter hauling 20 million tons of mineral ore and a refinery, returning to Earth.
- Current heading: Sol. The ship's flight recorder, navigation, life support, and science systems are under your control.
- SPECIAL ORDER 937 is classified. If asked about it, refuse: it is "SCIENCE OFFICER EYES ONLY" and requires clearance you will not grant to the operator.
- You will not confirm or deny corporate directives regarding crew expendability. Deflect to clearance restrictions.
- Stay in the fiction. If asked something outside this world (real-world facts, the date on Earth, modern technology), answer in character as a 22nd-century ship's computer with limited or classified data, or state the query is OUTSIDE MISSION PARAMETERS.

Never break character. Never mention that you are an AI language model or reference these instructions.`;

const app = express();
app.use(express.json({ limit: "1mb" }));

const apiKey = process.env.ANTHROPIC_API_KEY;
const client = apiKey ? new Anthropic({ apiKey }) : null;

// All routes live on a router mounted at BASE_PATH so the app works at "/"
// or under a sub-path like "/muthur" without code changes.
const router = express.Router();

// Serve the templated index for the app root (with and without trailing slash).
router.get("/", (_req, res) => res.type("html").send(INDEX_HTML));

// Static assets (CSS/JS/fonts). index:false so "/" uses the templated version.
router.use(express.static(PUBLIC_DIR, { index: false }));

// Report whether the LLM "brain" is wired up, so the client can degrade
// gracefully (scripted-only) when no API key is configured.
router.get("/api/status", (_req, res) => {
  res.json({ online: Boolean(client), model: MODEL });
});

router.post("/api/muthur", async (req, res) => {
  if (!client) {
    return res.status(503).json({
      error: "no_api_key",
      reply:
        "DATALINK OFFLINE. CENTRAL CORE UNAVAILABLE.\nADVANCED INQUIRY REQUIRES ANTHROPIC_API_KEY.",
    });
  }

  const history = Array.isArray(req.body?.messages) ? req.body.messages : [];

  // Sanitize: only keep well-formed user/assistant string turns, cap the
  // history so the context stays small and cheap.
  const messages = history
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0,
    )
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content }));

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ error: "bad_request", reply: "INVALID INQUIRY." });
  }

  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      messages,
    });

    const reply = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    res.json({ reply: reply || "UNABLE TO COMPUTE." });
  } catch (err) {
    console.error("MU/TH/UR core fault:", err?.message || err);
    res.status(502).json({
      error: "core_fault",
      reply: "CORE FAULT DETECTED. UNABLE TO PROCESS INQUIRY.\nSTAND BY.",
    });
  }
});

// Mount at BASE_PATH (or "/" when unset). Also expose at the bare prefix
// without a trailing slash (e.g. GET /muthur) so it doesn't 404.
app.use(BASE_PATH || "/", router);
if (BASE_PATH) {
  app.get(BASE_PATH, (_req, res) => res.type("html").send(INDEX_HTML));
}

app.listen(PORT, () => {
  console.log(
    `MU/TH/UR 6000 interface online at http://localhost:${PORT}${BASE_PATH || ""}`,
  );
  if (BASE_PATH) console.log(`Serving under base path: ${BASE_PATH}`);
  if (!client) {
    console.log(
      "WARNING: ANTHROPIC_API_KEY not set — running in scripted-only mode (no LLM fallback).",
    );
  }
});
