// Which AI provider answers. No DOM or storage here, so it can be tested in Node.

/**
 * `saved` is what this browser remembers: { id, options: { [id]: { baseUrl, model, apiKey } } }.
 * `info` is what the server offers: { server, presets }.
 * Returns { id, ready, llm }. `llm` goes in the request; undefined means the server's own settings.
 */
export function connectionFor(saved, info) {
  const exists = (id) => (id === "server" ? !!info.server : id === "custom" || info.presets.some((p) => p.id === id));
  const id = exists(saved.id) ? saved.id : info.server ? "server" : info.presets.find((p) => !p.needsKey)?.id ?? "";
  if (id === "server") return { id, ready: true, llm: undefined };
  if (!id) return { id, ready: false, llm: undefined };

  const preset = info.presets.find((p) => p.id === id);
  const mine = saved.options?.[id] ?? {};
  const text = (value) => String(value ?? "").trim();
  const llm = {
    baseUrl: preset ? preset.baseUrl : text(mine.baseUrl),
    model: text(mine.model) || (preset?.model ?? ""),
    apiKey: text(mine.apiKey),
  };
  return { id, ready: !!llm.baseUrl && !!llm.model && (!preset?.needsKey || !!llm.apiKey), llm };
}
