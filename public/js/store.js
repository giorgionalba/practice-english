// Everything the app remembers lives in this browser, under these keys.
const PREFIX = "practice-english:";
const MAX_MESSAGES = 120;
const MAX_CHARS = 300_000;
const MAX_ENTRIES = 500;

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; }
}
function remove(key) { try { localStorage.removeItem(PREFIX + key); } catch { /* storage blocked */ } }

const LANGS = ["es", "en", "pt", "fr", "it", "de"];
const browserLang = (navigator.language || "es").slice(0, 2).toLowerCase();

const saved = read("settings", {});
export const settings = {
  ui: browserLang === "es" ? "es" : "en",
  explainIn: LANGS.includes(browserLang) ? browserLang : "es",
  mode: "chat",
  speak: true,
  voice: "",
  rate: 0.95,
  ...(saved && typeof saved === "object" ? saved : {}),
};
if (!["es", "en"].includes(settings.ui)) settings.ui = "es";
if (!LANGS.includes(settings.explainIn)) settings.explainIn = "es";
if (!["chat", "correct"].includes(settings.mode)) settings.mode = "chat";
settings.rate = Math.min(1.3, Math.max(0.6, Number(settings.rate) || 0.95));

export function setSetting(key, value) {
  settings[key] = value;
  write("settings", settings);
}

/** The learner's AI providers, keys included: { id, options: { [id]: { baseUrl, model, apiKey } } }. */
export const llm = {
  load() {
    const saved = read("llm", {}), isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
    return isObject(saved) ? { ...saved, options: isObject(saved.options) ? saved.options : {} } : { options: {} };
  },
  choose(id) { write("llm", { ...this.load(), id }); },
  setOption(id, key, value) {
    const saved = this.load();
    write("llm", { ...saved, options: { ...saved.options, [id]: { ...saved.options[id], [key]: value } } });
  },
  clear: () => remove("llm"),
};

export const session = {
  get: () => read("session", false) === true,
  set: (on) => (on ? write("session", true) : remove("session")),
};

export const conversation = {
  load() {
    const list = read("conversation", []);
    return Array.isArray(list) ? list.filter((m) => m && typeof m.text === "string" && ["user", "assistant"].includes(m.role)) : [];
  },
  save(list) {
    let keep = list.slice(-MAX_MESSAGES);
    let size = keep.reduce((n, m) => n + m.text.length, 0);
    while (keep.length > 2 && size > MAX_CHARS) size -= keep.shift().text.length;
    while (!write("conversation", keep) && keep.length > 2) keep = keep.slice(Math.ceil(keep.length / 2));
  },
  clear: () => remove("conversation"),
};

export const notebook = {
  load() {
    const list = read("notebook", []);
    return Array.isArray(list) ? list.filter((e) => e && typeof e.original === "string" && typeof e.corrected === "string") : [];
  },
  /** Newest first. Repeating the same mistake moves the entry up instead of duplicating it. */
  add(entry) {
    const list = this.load().filter((e) => e.original !== entry.original || e.corrected !== entry.corrected);
    this.save([entry, ...list]);
  },
  save(list) { write("notebook", list.slice(0, MAX_ENTRIES)); },
  remove(id) { this.save(this.load().filter((e) => e.id !== id)); },
  clear: () => remove("notebook"),
};

/** Another tab changed something we show. */
export const onExternalChange = (key, fn) =>
  addEventListener("storage", (e) => { if (e.key === PREFIX + key || e.key === null) fn(); });
