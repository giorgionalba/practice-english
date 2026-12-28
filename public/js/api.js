export class ApiError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const BY_STATUS = { 400: "bad_request", 401: "auth", 413: "too_large", 429: "rate_limited", 500: "not_configured", 504: "timeout" };

async function request(path, options) {
  let res;
  try { res = await fetch(path, options); } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new ApiError("network");
  }
  if (res.ok) return res;
  const body = await res.json().catch(() => null);
  throw new ApiError(typeof body?.error === "string" ? body.error : BY_STATUS[res.status] || "upstream");
}
const post = (path, body, signal) => request(path, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}), signal,
});

export const me = () => request("/api/me");
export const login = (password) => post("/api/login", { password });
export const llmInfo = () => request("/api/llm").then((res) => res.json());
export const logout = () => post("/api/logout");

/** Streams a reply. Calls onDelta(text) per chunk; resolves to { truncated }. */
export async function chat(payload, { signal, onDelta }) {
  const res = await post("/api/chat", payload, signal);
  if (!res.body) throw new ApiError("upstream");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() + "\n" : decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        let event;
        try { event = JSON.parse(line.slice(5)); } catch { continue; }
        if (event.error) throw new ApiError(event.error);
        if (typeof event.delta === "string") onDelta(event.delta);
        if (event.done) return { truncated: !!event.truncated };
      }
      if (done) throw new ApiError("network"); // closed without a "done" event
    }
  } catch (e) {
    if (e instanceof ApiError || e.name === "AbortError") throw e;
    throw new ApiError("network");
  } finally {
    reader.cancel().catch(() => {});
  }
}
