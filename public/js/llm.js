// Which AI provider answers. No DOM or storage here, so it can be tested in Node.

/**
 * `saved` is what this browser remembers: { id, options: { [id]: { baseUrl, model, apiKey } } }.
 * `info` is what the server offers: { server, presets, clis }. The id of a CLI is "cli:" and its name.
 * Returns { id, ready, llm }. `llm` goes in the request; undefined means the server's own settings.
 */
export function connectionFor(saved, info) {
  const clis = info.clis ?? [];
  const cli = clis.find((c) => `cli:${c.id}` === saved.id);
  if (cli) return { id: saved.id, ready: cli.status === "ready", llm: { cli: cli.id, model: String(saved.options?.[saved.id]?.model ?? "").trim() } };

  const exists = (id) => (id === "server" ? !!info.server : id === "custom" || info.presets.some((p) => p.id === id));
  // Someone with a subscription ready chooses it: the app does not spend it without asking.
  const free = clis.some((c) => c.status === "ready") ? undefined : info.presets.find((p) => !p.needsKey);
  const id = exists(saved.id) ? saved.id : info.server ? "server" : free?.id ?? "";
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

/** `saved` with one field changed. A custom URL's key goes away with it, so it never reaches another service. */
export function withOption(saved, id, key, value) {
  const before = saved.options?.[id] ?? {};
  const after = { ...before, [key]: value };
  if (key === "baseUrl" && value !== before.baseUrl) after.apiKey = "";
  return { ...saved, options: { ...saved.options, [id]: after } };
}
