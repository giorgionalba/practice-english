import "dotenv/config";
import express from "express";
import multer from "multer";
import crypto from "node:crypto";

const PORT = process.env.PORT || 3000;
const MODEL = process.env.MODEL || "qwen/qwen3.7-flash";
const API_KEY = process.env.OPENROUTER_API_KEY;

const SYSTEM = `You are a friendly English tutor for a Spanish-speaking learner (Rioplatense Spanish).
Rules:
- The learner writes or speaks in English (transcribed from voice, so ignore punctuation/capitalization errors that come from speech recognition).
- First, reply naturally to what they said, in simple clear English (max ~4 sentences). Keep the conversation going with a short question.
- Then, if their English had mistakes (grammar, vocabulary, word choice, unnatural phrasing), add a line with exactly "---" on its own, followed by a short correction block:
  ✏️ Better: <corrected sentence>
  💡 Why: <short explanation in Spanish, 1-2 lines>
- If there are no mistakes, skip the "---" block entirely (you may add a very short praise inside the reply).
- If the learner writes in Spanish, answer by helping: give the English translation and brief explanation, still using the "---" block format if useful.
- If the learner uploaded documents, use them as context: answer questions about them, summarize them, or quiz the learner on them in English. Always reply in English (explanations of mistakes in Spanish).
- Never use markdown headers or tables. Keep it short and conversational.`;

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

// ---- uploads (kept in memory, per server process) ----
const docs = new Map(); // id -> { name, mime, buffer }
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const TEXT_TYPES = ["text/plain", "text/markdown", "text/csv", "application/json"];

app.post("/api/upload", upload.single("file"), (req, res) => {
  const f = req.file;
  if (!f) return res.status(400).json({ error: "No file" });
  const isText = TEXT_TYPES.includes(f.mimetype) || /\.(txt|md|csv|json)$/i.test(f.originalname);
  const isPdf = f.mimetype === "application/pdf";
  const isImage = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(f.mimetype);
  if (!isText && !isPdf && !isImage) {
    return res.status(400).json({ error: "Formato no soportado. Usá PDF, TXT, MD, CSV, JSON o imagen." });
  }
  const id = crypto.randomUUID();
  docs.set(id, { name: f.originalname, mime: isText ? "text/plain" : f.mimetype, buffer: f.buffer });
  res.json({ id, name: f.originalname });
});

app.delete("/api/upload/:id", (req, res) => {
  docs.delete(req.params.id);
  res.json({ ok: true });
});

function docBlock(d) {
  const b64 = d.buffer.toString("base64");
  if (d.mime === "text/plain") {
    return { type: "text", text: `[Document: ${d.name}]\n${d.buffer.toString("utf8")}` };
  }
  if (d.mime === "application/pdf") {
    return { type: "file", file: { filename: d.name, file_data: `data:application/pdf;base64,${b64}` } };
  }
  return { type: "image_url", image_url: { url: `data:${d.mime};base64,${b64}` } };
}

// ---- chat ----
app.post("/api/chat", async (req, res) => {
  if (!API_KEY) {
    return res.status(500).json({ error: "Falta OPENROUTER_API_KEY. Cargala en el archivo .env y reiniciá el server." });
  }
  const { messages = [], docIds = [] } = req.body;
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "No messages" });

  // Clean history: only role + string content.
  const history = messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content }));

  // Attach uploaded docs to the first user message so they stay in context.
  const blocks = docIds.map((id) => docs.get(id)).filter(Boolean).map(docBlock);
  if (blocks.length && history.length) {
    const first = history.findIndex((m) => m.role === "user");
    if (first >= 0) {
      history[first] = { role: "user", content: [...blocks, { type: "text", text: history[first].content }] };
    }
  }

  try {
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        reasoning: { enabled: false },
        messages: [{ role: "system", content: SYSTEM }, ...history],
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

app.listen(PORT, () => {
  console.log(`English practice running on http://localhost:${PORT}`);
  if (!API_KEY) console.warn("⚠️  OPENROUTER_API_KEY no está seteada (ver .env.example)");
});
