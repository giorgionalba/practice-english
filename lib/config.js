import { homedir } from "node:os";
import path from "node:path";

const BASE_URL = "https://openrouter.ai/api/v1";

export function loadConfig(env = {}) {
  // All of these must fit in Vercel's maxDuration (60 s, see vercel.json).
  const timeouts = { firstToken: 45_000, idle: 20_000, total: 55_000 };
  const host = env.HOST || "127.0.0.1";
  const trustProxy = parseTrustProxy(env);
  // Only this computer can reach the server, so whoever uses it owns the CLIs and the models that run here.
  const local = !env.VERCEL && !trustProxy && /^(localhost|::1|127(\.\d+){3})$/.test(host);
  return {
    host,
    local,
    port: env.PORT || 3000,
    password: env.APP_PASSWORD || "",
    apiKey: env.OPENROUTER_API_KEY || "",
    sessionSecret: env.SESSION_SECRET || "",
    model: env.MODEL || "qwen/qwen3.7-flash",
    baseUrl: (env.OPENROUTER_BASE_URL || BASE_URL).replace(/\/+$/, ""),
    trustProxy,
    loginDelayMs: 700, // slows down password guessing
    chatPerMinute: 20, // per IP
    timeouts,
    // A model on someone's computer may have to load first, and then it writes slowly.
    slowTimeouts: env.VERCEL ? timeouts : { firstToken: 180_000, idle: 60_000, total: 600_000 },
    // Ollama and LM Studio. On Vercel, localhost is not the learner's computer.
    localModels: !env.VERCEL && (env.LOCAL_MODELS ? env.LOCAL_MODELS !== "false" : local),
    command: parseCommand(env.LLM_COMMAND),
    commandName: env.LLM_COMMAND_NAME || "",
    cliDirs: cliDirs(env.PATH),
    allowedUrls: (env.LLM_ALLOWED_URLS || "").split(",").map((url) => url.trim()).filter(Boolean),
  };
}

/** `["my-cli", "-p"]`, or `my-cli -p` when no argument has spaces. No shell ever reads it. */
function parseCommand(value = "") {
  const text = value.trim();
  if (!/^[[{]/.test(text)) return text ? text.split(/\s+/) : null;
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) && list.length && list.every((part) => typeof part === "string") && list[0] ? list : null;
  } catch {
    return null;
  }
}

/** Where to look for CLIs: PATH without relative folders or npm's, and the usual places a desktop launcher misses. */
function cliDirs(value = "") {
  const usual = process.platform === "win32" ? [] : ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  const dirs = [...value.split(path.delimiter), path.join(homedir(), ".local", "bin"), ...usual];
  return [...new Set(dirs)].filter((dir) => path.isAbsolute(dir) && !dir.includes("node_modules"));
}

// X-Forwarded-For can be forged by anyone who reaches the server directly, so it is
// ignored unless we know there is a proxy. Vercel always overwrites the header.
function parseTrustProxy({ TRUST_PROXY, VERCEL }) {
  const value = (TRUST_PROXY || "").trim();
  if (!value) return VERCEL ? 1 : false;
  if (value === "false") return false;
  if (value === "true") return 1; // Express' own `true` would trust a forged header
  return /^\d+$/.test(value) ? Number(value) : value; // hops, or a list of IPs / subnets
}
