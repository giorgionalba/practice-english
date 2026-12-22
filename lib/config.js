const BASE_URL = "https://openrouter.ai/api/v1";

export function loadConfig(env = {}) {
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
    // All of these must fit in Vercel's maxDuration (60 s, see vercel.json).
    timeouts: { firstToken: 45_000, idle: 20_000, total: 55_000 },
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
