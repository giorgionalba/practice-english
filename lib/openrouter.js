import { ApiError } from "./errors.js";

const MAX_LINE = 1024 * 1024; // a stream line this long is not a chat delta

/**
 * Asks OpenRouter for a completion and yields `{ delta }` objects, then one
 * `{ done: true, truncated }`. Throws ApiError if anything goes wrong.
 * `onActivity` runs every time bytes arrive.
 */
export async function* streamCompletion({ config, messages, signal, onActivity }) {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 1500,
      reasoning: { enabled: false },
      stream: true,
      messages,
    }),
    signal,
  });

  const isStream = response.headers.get("content-type")?.includes("text/event-stream");
  if (!response.ok || !isStream) {
    const error = parseJson(await response.text())?.error;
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
    if (buffer.length > MAX_LINE) throw upstreamError(null, "stream line too long");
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

function upstreamError(status, message) {
  const code = { 408: "timeout", 429: "rate_limited", 504: "timeout", 524: "timeout" }[status] ?? "upstream";
  return new ApiError(code, `${status ?? "stream"} ${JSON.stringify(String(message ?? "")).slice(0, 200)}`);
}
