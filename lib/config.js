const BASE_URL = "https://openrouter.ai/api/v1";

export function loadConfig(env = {}) {
  // All of these must fit in Vercel's maxDuration (60 s, see vercel.json).
  const timeouts = { firstToken: 45_000, idle: 20_000, total: 55_000 };
  return {
    port: env.PORT || 3000,
    password: env.APP_PASSWORD || "",
    apiKey: env.OPENROUTER_API_KEY || "",
    sessionSecret: env.SESSION_SECRET || "",
    model: env.MODEL || "qwen/qwen3.7-flash",
    baseUrl: (env.OPENROUTER_BASE_URL || BASE_URL).replace(/\/+$/, ""),
    trustProxy: parseTrustProxy(env),
    loginDelayMs: 700, // slows down password guessing
    chatPerMinute: 20, // per IP
    timeouts,
    // A model on someone's computer may have to load first, and then it writes slowly.
    slowTimeouts: env.VERCEL ? timeouts : { firstToken: 180_000, idle: 60_000, total: 600_000 },
    localModels: !env.VERCEL, // there, localhost is not the learner's computer
    allowedUrls: (env.LLM_ALLOWED_URLS || "").split(",").map((url) => url.trim()).filter(Boolean),
  };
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
