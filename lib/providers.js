import { resolveCli } from "./cli.js";
import { ApiError } from "./errors.js";

/**
 * Services with an OpenAI-compatible endpoint that a learner can choose in Settings.
 * `params` is what each one accepts, since most reject the parameters they don't know.
 * Reasoning counts against the token limit, so it is kept low and gets more room than the 1500 of a plain reply.
 * Endpoints, models and free tiers checked in December 2026; the learner can type another model.
 */
const PRESETS = [
  { id: "ollama", name: "Ollama", kind: "local", baseUrl: "http://localhost:11434/v1", model: "gemma4:e4b", keyUrl: "",
    params: { max_tokens: 4000, reasoning_effort: "none" } },
  { id: "lmstudio", name: "LM Studio", kind: "local", baseUrl: "http://localhost:1234/v1", model: "", keyUrl: "",
    params: { max_tokens: 4000 } },
  { id: "groq", name: "Groq", kind: "free", baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", keyUrl: "https://console.groq.com/keys",
    params: { max_completion_tokens: 2000 } }, // the free tier has 8K tokens per minute
  { id: "gemini", name: "Google Gemini", kind: "free", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-helium", keyUrl: "https://aistudio.google.com/apikey",
    params: { max_tokens: 4000, reasoning_effort: "low" } },
  { id: "openrouter", name: "OpenRouter", kind: "free", baseUrl: "https://openrouter.ai/api/v1", model: "openrouter/free", keyUrl: "https://openrouter.ai/keys", pdf: true,
    params: { max_tokens: 4000, reasoning: { effort: "low", exclude: true } } },
  { id: "openai", name: "OpenAI", kind: "paid", baseUrl: "https://api.openai.com/v1", model: "gpt-6-luna", keyUrl: "https://platform.openai.com/api-keys", pdf: true,
    params: { max_completion_tokens: 4000 } },
  { id: "anthropic", name: "Anthropic", kind: "paid", baseUrl: "https://api.anthropic.com/v1", model: "claude-haiku-5-5", keyUrl: "https://platform.claude.com/settings/keys",
    params: { max_tokens: 4000 } },
];

const offered = (config) => PRESETS.filter((p) => p.kind !== "local" || config.localModels);

/** What the settings page needs to know. No secrets here. */
export function describeProviders(config) {
  return {
    server: config.apiKey ? { model: config.model } : null,
    presets: offered(config).map(({ id, name, kind, baseUrl, model, keyUrl }) => ({ id, name, kind, baseUrl, model, keyUrl, needsKey: kind !== "local" })),
  };
}

/**
 * Where to send a chat. `llm` is the learner's own `{ baseUrl, model, apiKey }` or `{ cli, model }`; without it, the server's settings.
 * The two never mix: the server's key only goes to the server's URL.
 */
export function resolveConnection(llm, config) {
  if (llm === undefined) {
    if (!config.apiKey) throw new ApiError("not_configured");
    const { baseUrl, model, apiKey, timeouts } = config;
    return { own: false, baseUrl, model, apiKey, timeouts, pdf: true, params: { max_tokens: 1500, reasoning: { enabled: false } } };
  }

  if (llm?.cli !== undefined) return resolveCli(llm, config);

  const { baseUrl, model, apiKey = "" } = llm ?? {};
  const isText = (value, max) => typeof value === "string" && value.length <= max;
  if (!isText(baseUrl, 500) || !isText(model, 200) || !model.trim()) throw new ApiError("bad_request");
  if (!isText(apiKey, 1000) || /[^\x21-\x7e]/.test(apiKey)) throw new ApiError("bad_request"); // it goes in a header

  const url = normalizeUrl(baseUrl);
  const preset = offered(config).find((p) => p.baseUrl === url);
  // Whoever knows the password could otherwise make this server call any address of its network.
  if (!url || !(preset || config.allowedUrls.some((allowed) => allowed === "*" || normalizeUrl(allowed) === url))) throw new ApiError("llm_url");

  const cloud = preset && preset.kind !== "local";
  return {
    own: true,
    baseUrl: url,
    model: model.trim(),
    apiKey,
    timeouts: cloud ? config.timeouts : config.slowTimeouts,
    pdf: preset ? Boolean(preset.pdf) : true, // unknown services decide for themselves
    params: preset?.params ?? { max_tokens: 4000 },
  };
}

/** The URL without a final slash, or "" if it is not a plain http(s) address. */
function normalizeUrl(value) {
  if (!URL.canParse(value)) return "";
  const { protocol, origin, pathname, username, password, search, hash } = new URL(value);
  if (!/^https?:$/.test(protocol) || username || password || search || hash) return "";
  return origin + pathname.replace(/\/+$/, "");
}
