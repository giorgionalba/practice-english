import { ApiError } from "./errors.js";

const MAX_LINE = 1024 * 1024; // a stream line this long is not a chat delta

/**
 * Asks an OpenAI-compatible API for a completion and yields `{ delta }` objects, then one
 * `{ done: true, truncated }`. Throws ApiError if anything goes wrong.
 * `onActivity` runs every time bytes arrive.
 */
export async function* streamCompletion({ connection, messages, signal, onActivity }) {
  const { own, baseUrl, model, apiKey, params } = connection;
  const upstreamError = own ? ownError : serverError;
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(apiKey && { Authorization: `Bearer ${apiKey}` }) },
    body: JSON.stringify({ model, ...params, stream: true, messages }),
    redirect: own ? "error" : "follow", // a redirect would skip the check of the URL
    signal,
  }).catch((err) => {
    throw own && !signal.aborted && !isTimeout(err) ? new ApiError("llm_unreachable", errorName(err)) : err;
  });

  const isStream = response.headers.get("content-type")?.includes("text/event-stream");
  if (!response.ok || !isStream) {
    const body = parseJson(await response.text());
    const error = (Array.isArray(body) ? body[0] : body)?.error; // Gemini sends a list
    throw upstreamError(response.ok ? error?.code : response.status, error?.message ?? "not an event stream");
  }

  let finishReason = null;
  for await (const data of sseData(response.body, onActivity)) {
    if (data === "[DONE]") {
      finishReason ??= "stop";
      break;
    }
    const event = parseJson(data);
    if (!event) throw upstreamError(null, "invalid JSON in stream");
    if (event.error) throw upstreamError(event.error.code, event.error.message);
    const choice = event.choices?.[0];
    if (typeof choice?.delta?.content === "string" && choice.delta.content) yield { delta: choice.delta.content };
    if (choice?.finish_reason === "error") throw upstreamError(null, "finish_reason: error");
    finishReason = choice?.finish_reason ?? finishReason;
  }
  if (!finishReason) throw upstreamError(null, "stream ended early");
  yield { done: true, truncated: finishReason === "length" || finishReason === "content_filter" };
}

/** Yields the value of each `data:` line, however the bytes were split. */
export async function* sseData(body, onActivity = () => {}) {
  const decoder = new TextDecoder(); // keeps incomplete UTF-8 characters between chunks
  let buffer = "";
  for await (const chunk of body) {
    onActivity();
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    if (buffer.length > MAX_LINE) throw new ApiError("upstream", "stream line too long");
    yield* lines.filter(isData).map(dataValue);
  }
  buffer += decoder.decode();
  if (isData(buffer)) yield dataValue(buffer);
}

const isData = (line) => line.startsWith("data:"); // the rest are comments, blanks or other fields
const dataValue = (line) => line.slice(5).trim();

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const TIMEOUT_CODES = ["UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "ETIMEDOUT"];
export const errorName = (err) => String(err.cause?.code ?? err.code ?? err.name);
export const isTimeout = (err) => TIMEOUT_CODES.includes(errorName(err));

const CODES = { 408: "timeout", 429: "rate_limited", 504: "timeout", 524: "timeout" };

function serverError(status, message) {
  return new ApiError(CODES[status] ?? "upstream", `${status ?? "stream"} ${JSON.stringify(String(message ?? "")).slice(0, 200)}`);
}

/** The provider's message stays out of the log: some repeat the key they received. */
function ownError(status, message) {
  let code = { ...CODES, 401: "llm_key", 402: "llm_quota", 403: "llm_key", 429: "llm_quota" }[status];
  if (!code && status >= 400 && status < 500) code = status === 400 && /api.?key/i.test(message) ? "llm_key" : "llm_request";
  return new ApiError(code ?? "upstream", typeof status === "number" ? `status ${status}` : "stream");
}
