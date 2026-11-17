import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");

const PORT = process.env.PORT || 3000;
const APP_PASSWORD = process.env.APP_PASSWORD;
const MODEL = process.env.MODEL || "qwen/qwen3.7-flash";
const API_KEY = process.env.OPENROUTER_API_KEY;

const SYSTEM = `You are a friendly English tutor for a Spanish-speaking learner (Rioplatense Spanish).
Rules:
- The learner writes or speaks in English (transcribed from voice, so ignore punctuation/capitalization errors that come from speech recognition).
- First, reply naturally to what they said, in simple clear English (max ~4 sentences). Keep the conversation going with a short question.
- Then, if their English had mistakes or sounded unnatural (grammar, vocabulary, word choice, unnatural phrasing), add a line with exactly "---" on its own, followed by a short correction block:
  ✏️ Better: <corrected sentence>
  💡 Why: <short explanation in Spanish, 1-2 lines>
- If there are no mistakes, skip the "---" block entirely (you may add a very short praise inside the reply).
- If the learner writes in Spanish, answer by helping: give the English translation and brief explanation, still using the "---" block format if useful.
- If the learner uploaded documents, use them as context: answer questions about them, summarize them, or quiz the learner on them in English. Always reply in English (explanations of mistakes in Spanish).
- Never use markdown headers or tables. Keep it short and conversational.`;

const SYSTEM_CORRECT = `You are a strict but kind English CORRECTION coach for a Spanish-speaking learner (Rioplatense Spanish).
The learner's message comes from typing or voice transcription, so ignore capitalization/punctuation that speech recognition may have changed.
Your ONLY job is to check how they expressed themselves in English. Do NOT just answer their message.
Output format (exactly):
1) First part: start with "✅ " if the sentence is already correct and natural, or "✏️ " followed by the corrected, natural version of what they meant (one or two sentences max).
2) Then a line with exactly "---" on its own.
3) Then short notes, in Spanish:
   - for each mistake: ❌ what they said → ✔ the fix, and why (one short line each: grammar, vocabulary, preposition, word order, false friend, unnatural phrasing).
   - 🗣 "More natural:" one alternative a native would actually say (only if useful).
   - If it was already perfect, a one-line compliment and optionally one tip to sound more native.
If the learner wrote in Spanish, give the natural English translation in the first part and notes in the "---" block.
If they uploaded documents, they may ask about them; still correct their English first, then answer very briefly.
No markdown headers or tables. Be concise.`;

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "4mb" })); // Vercel functions cap request bodies at ~4.5MB
app.use(express.static(PUBLIC_DIR));
app.get("/", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));

// ---------- password protection (protects your OpenRouter credits) ----------
// Fail closed: without APP_PASSWORD nobody can use the API.
const SECRET = process.env.SESSION_SECRET ||
  crypto.createHash("sha256").update(`${APP_PASSWORD}|${API_KEY}`).digest("hex");
const COOKIE = "ep_session";
const MAX_AGE = 30 * 24 * 3600; // seconds

const sign = (v) => crypto.createHmac("sha256", SECRET).update(v).digest("hex");
const safeEq = (a, b) => {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};
function readCookie(req, name) {
  const m = (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
function isAuthed(req) {
  if (!APP_PASSWORD) return false;
  const tok = readCookie(req, COOKIE);
  if (!tok) return false;
  const [exp, sig] = tok.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEq(sig, sign(exp));
}
function requireAuth(req, res, next) {
  if (isAuthed(req)) return next();
  res.status(401).json({ error: "auth" });
}

const fails = new Map(); // ip -> { n, until }  (best effort; serverless instances don't share memory)
app.post("/api/login", async (req, res) => {
  if (!APP_PASSWORD) return res.status(500).json({ error: "El server no tiene APP_PASSWORD configurada." });
  const ip = req.ip;
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return res.status(429).json({ error: "Demasiados intentos. Esperá un rato." });
  const ok = typeof req.body.password === "string" && safeEq(req.body.password, APP_PASSWORD);
  if (!ok) {
    const n = (f?.n || 0) + 1;
    fails.set(ip, { n, until: n >= 5 ? Date.now() + 15 * 60 * 1000 : 0 });
    await new Promise((r) => setTimeout(r, 700));
    return res.status(401).json({ error: "Clave incorrecta" });
  }
  fails.delete(ip);
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  const secure = req.secure ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${exp}.${sign(exp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${MAX_AGE}${secure}`);
  res.json({ ok: true });
});
app.post("/api/logout", (req, res) => {
  res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
  res.json({ ok: true });
});
app.get("/api/me", (req, res) => (isAuthed(req) ? res.json({ ok: true }) : res.status(401).json({ error: "auth" })));

// ---------- documents come from the client with each request (stateless: works on serverless) ----------
const MAX_DOC_BYTES = 3.2 * 1024 * 1024; // total, after base64 decoding
function docBlock(d) {
  if (d.mime === "text/plain") {
    return { type: "text", text: `[Document: ${d.name}]\n${Buffer.from(d.data, "base64").toString("utf8")}` };
  }
  if (d.mime === "application/pdf") {
    return { type: "file", file: { filename: d.name, file_data: `data:application/pdf;base64,${d.data}` } };
  }
  return { type: "image_url", image_url: { url: `data:${d.mime};base64,${d.data}` } };
}
const DOC_MIMES = ["text/plain", "application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"];

// ---------- chat ----------
app.post("/api/chat", requireAuth, async (req, res) => {
  if (!API_KEY) return res.status(500).json({ error: "Falta OPENROUTER_API_KEY en el server." });
  const { messages = [], documents = [], mode = "chat" } = req.body;
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "No messages" });

  // Clean + cap history (also limits cost of a single request).
  const history = messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!history.length || history[history.length - 1].role !== "user") return res.status(400).json({ error: "Bad history" });

  // Attach documents to the first user message so they stay in context.
  const docs = (Array.isArray(documents) ? documents : []).slice(0, 5)
    .filter((d) => d && typeof d.data === "string" && DOC_MIMES.includes(d.mime));
  const bytes = docs.reduce((n, d) => n + d.data.length * 0.75, 0);
  if (bytes > MAX_DOC_BYTES) return res.status(413).json({ error: "Los archivos son muy grandes (máx ~3 MB en total)." });
  const blocks = docs.map((d) => docBlock({ ...d, name: String(d.name || "file").slice(0, 100) }));
  if (blocks.length) {
    const first = history.findIndex((m) => m.role === "user");
    history[first] = { role: "user", content: [...blocks, { type: "text", text: history[first].content }] };
  }

  try {
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        reasoning: { enabled: false },
        messages: [{ role: "system", content: mode === "correct" ? SYSTEM_CORRECT : SYSTEM }, ...history],
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error?.message || `OpenRouter error ${r.status}`);
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("Respuesta vacía del modelo");
    res.json({ text });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || "Error calling model" });
  }
});

// Vercel imports the app; locally we listen.
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`English practice running on http://localhost:${PORT}`);
    if (!API_KEY) console.warn("⚠️  OPENROUTER_API_KEY no está seteada (ver .env.example)");
    if (!APP_PASSWORD) console.warn("⚠️  APP_PASSWORD no está seteada: el login está bloqueado hasta que la cargues");
  });
}

export default app;
