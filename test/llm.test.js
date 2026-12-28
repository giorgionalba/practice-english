import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../lib/config.js";
import { resolveConnection } from "../lib/providers.js";
import { connectionFor, withOption } from "../public/js/llm.js";
import { ask, assertError, chunk, readEvents, replyWith, startApp, startChat, startSse } from "./helpers.js";

const KEY = "sk-user-SENTINEL";
const ok = replyWith(chunk("Hi"), chunk("", "stop"), "data: [DONE]\n\n");
const json = (status, body) => (res) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

/** App without a server key, whose fake upstream is an allowed URL. `own()` is a chat body that uses it. */
async function startOwn(t, reply, overrides = {}) {
  const app = await startChat(t, reply, { apiKey: "", sessionSecret: "s", allowedUrls: ["*"], ...overrides });
  const own = (llm = {}, body = ask()) => ({ ...body, llm: { baseUrl: app.upstream, model: "my-model", ...llm } });
  return { ...app, own };
}

// ---------- requests with the learner's own connection ----------

test("replies through the learner's endpoint, with no server key and no API key", async (t) => {
  const { chat, own, requests } = await startOwn(t, ok);
  const res = await chat(own());
  assert.equal(res.status, 200);
  assert.deepEqual(await readEvents(res), [{ delta: "Hi" }, { done: true }]);
  assert.equal(requests[0].url, "/chat/completions");
  assert.equal(requests[0].headers.authorization, undefined);
  assert.equal(requests[0].body.model, "my-model");
  assert.equal(requests[0].body.stream, true);
  assert.equal(requests[0].body.reasoning, undefined, "an OpenRouter-only parameter");
});

test("sends the learner's key, and never the server's", async (t) => {
  const { chat, own, requests } = await startOwn(t, ok, { apiKey: "server-key" });
  await (await chat(own({ apiKey: KEY }))).text();
  await (await chat(own())).text();
  assert.deepEqual(requests.map((r) => r.headers.authorization), [`Bearer ${KEY}`, undefined]);
});

test("without `llm` the server's OpenRouter settings work as before", async (t) => {
  const { chat, requests } = await startChat(t, ok);
  await (await chat(ask())).text();
  const { messages, ...params } = requests[0].body;
  assert.equal(messages.length, 2);
  assert.deepEqual(params, { model: "qwen/qwen3.7-flash", max_tokens: 1500, reasoning: { enabled: false }, stream: true });
  assert.equal(requests[0].headers.authorization, "Bearer test-key");
});

test("text files go as plain text, which text-only models need; images keep their parts", async (t) => {
  const { chat, own, requests } = await startOwn(t, ok);
  const doc = (mime) => ({ name: "a", mime, data: Buffer.from("hello").toString("base64") });
  await (await chat(own({}, { ...ask(), documents: [doc("text/plain")] }))).text();
  await (await chat(own({}, { ...ask(), documents: [doc("image/png")] }))).text();
  assert.match(requests[0].body.messages[1].content, /hello[\s\S]*I has a dog$/);
  assert.equal(requests[1].body.messages[1].content[1].type, "image_url");
});

test("PDFs are refused up front for the providers that cannot take them", async (t) => {
  const { chat } = await startOwn(t, ok);
  const documents = [{ name: "a.pdf", mime: "application/pdf", data: Buffer.from("%PDF").toString("base64") }];
  const llm = { baseUrl: "https://api.groq.com/openai/v1", model: "m", apiKey: KEY };
  await assertError(assert, await chat({ ...ask(), documents, llm }), 400, "llm_pdf");
});

// ---------- errors ----------

test("provider errors say what to fix, and the key never reaches the log or the reply", async (t) => {
  const checkLog = (code) => { // startApp mocks console.error again for each app
    const logged = JSON.stringify(console.error.mock.calls.map((call) => call.arguments.map(String)));
    assert.match(logged, new RegExp(`Chat failed \\(${code}\\)`));
    assert.doesNotMatch(logged, /SENTINEL/);
  };
  const echo = { error: { message: `Incorrect API key provided: ${KEY}` } };
  const cases = [
    [json(401, echo), 502, "llm_key"],
    [json(403, echo), 502, "llm_key"],
    [json(400, [{ error: { message: `Please pass a valid API key ${KEY}` } }]), 502, "llm_key"], // Gemini
    [json(400, { error: { message: `bad parameter ${KEY}` } }), 502, "llm_request"],
    [json(404, { error: { message: "model not found" } }), 502, "llm_request"],
    [json(402, echo), 429, "llm_quota"],
    [json(429, echo), 429, "llm_quota"],
    [json(500, echo), 502, "upstream"],
    [json(200, echo), 502, "upstream"],
    [replyWith(`data: ${JSON.stringify(echo)}\n\n`), 502, "upstream"],
    [(res) => res.destroy(), 502, "llm_unreachable"],
  ];
  for (const [reply, status, code] of cases) {
    const { chat, own } = await startOwn(t, reply);
    await assertError(assert, await chat(own({ apiKey: KEY })), status, code);
    checkLog(code);
  }
  const { chat, own } = await startOwn(t, (res) => {
    startSse(res);
    res.end(chunk("Hi") + `data: ${JSON.stringify(echo)}\n\n`);
  });
  assert.deepEqual(await readEvents(await chat(own({ apiKey: KEY }))), [{ delta: "Hi" }, { error: "upstream" }]);
  checkLog("upstream");
});

test("rejects an invalid connection without calling anyone", async (t) => {
  const { chat, own, requests } = await startOwn(t, ok, { chatPerMinute: 1000 });
  const bad = ["x", [], {}, { baseUrl: 1, model: "m" }, { baseUrl: "http://localhost:1/v1" }];
  for (const llm of bad) await assertError(assert, await chat({ ...ask(), llm }), 400, "bad_request");
  for (const llm of [{ model: " " }, { model: "m".repeat(201) }, { apiKey: 1 }, { apiKey: "a\r\nX-Evil: 1" }, { apiKey: "ñ" }, { apiKey: "k".repeat(1001) }]) {
    await assertError(assert, await chat(own(llm)), 400, "bad_request");
  }
  assert.equal(requests.length, 0);
});

// ---------- which URLs the server may call ----------

test("only listed URLs are called, so the server is not an open proxy", async (t) => {
  const { chat, own, requests } = await startOwn(t, ok, { allowedUrls: [] });
  await assertError(assert, await chat(own()), 400, "llm_url");
  assert.equal(requests.length, 0);

  const allowed = (baseUrl, env = {}) => {
    try {
      return resolveConnection({ baseUrl, model: "m" }, loadConfig(env)).baseUrl;
    } catch (err) {
      return err.code;
    }
  };
  assert.equal(allowed("http://localhost:11434/v1/"), "http://localhost:11434/v1");
  assert.equal(allowed("https://api.groq.com/openai/v1"), "https://api.groq.com/openai/v1");
  for (const url of [
    "http://169.254.169.254/latest", "http://localhost:22/v1", "http://localhost:11434/api", "http://localhost:11434/v1/../api",
    "https://api.groq.com.evil.test/openai/v1", "https://api.groq.com@evil.test/openai/v1", "file:///etc/passwd", "nonsense",
  ]) assert.equal(allowed(url), "llm_url", url);

  assert.equal(allowed("http://localhost:11434/v1", { VERCEL: "1" }), "llm_url", "no local models on Vercel");
  const env = { LLM_ALLOWED_URLS: "http://gpu:8080/v1/, http://host.docker.internal:11434/v1" };
  assert.equal(allowed("http://gpu:8080/v1", env), "http://gpu:8080/v1");
  assert.equal(allowed("http://gpu:8081/v1", env), "llm_url");
  const any = { LLM_ALLOWED_URLS: "*" };
  assert.equal(allowed("http://10.0.0.5:9000/v1", any), "http://10.0.0.5:9000/v1");
  for (const url of ["http://user:pass@host/v1", "http://host/v1?x=1", "http://host/v1#x", "file:///etc/passwd"]) assert.equal(allowed(url, any), "llm_url", url);
});

test("does not follow redirects with the learner's connection", async (t) => {
  const { chat, own, requests } = await startOwn(t, (res, req) => {
    if (req.url === "/elsewhere") return ok(res);
    res.writeHead(307, { Location: "/elsewhere" });
    res.end();
  });
  await assertError(assert, await chat(own({ apiKey: KEY })), 502, "llm_unreachable");
  assert.equal(requests.length, 1);
});

test("local models get more time, except on Vercel", () => {
  const firstToken = (baseUrl, env) => resolveConnection({ baseUrl, model: "m" }, loadConfig({ LLM_ALLOWED_URLS: "*", ...env })).timeouts.firstToken;
  assert.ok(firstToken("http://localhost:11434/v1") > 45_000);
  assert.equal(firstToken("https://api.groq.com/openai/v1"), 45_000);
  assert.equal(firstToken("http://10.0.0.5/v1", { VERCEL: "1" }), 45_000);
});

// ---------- what the page is offered ----------

test("/api/llm lists the providers, behind the password and without secrets", async (t) => {
  const { url, login } = await startApp(t);
  await assertError(assert, await fetch(`${url}/api/llm`), 401, "auth");
  const res = await fetch(`${url}/api/llm`, { headers: { Cookie: await login() } });
  const text = await res.text();
  assert.doesNotMatch(text, /test-key/);
  const info = JSON.parse(text);
  assert.deepEqual(info.server, { model: "qwen/qwen3.7-flash" });
  const ids = info.presets.map((p) => p.id);
  assert.deepEqual(ids, ["ollama", "lmstudio", "groq", "gemini", "openrouter", "openai", "anthropic"]);
  assert.deepEqual(info.presets.filter((p) => !p.needsKey).map((p) => p.baseUrl), ["http://localhost:11434/v1", "http://localhost:1234/v1"]);

  const onVercel = await startApp(t, { apiKey: "", sessionSecret: "s", localModels: false });
  const other = await (await fetch(`${onVercel.url}/api/llm`, { headers: { Cookie: await onVercel.login() } })).json();
  assert.equal(other.server, null);
  assert.ok(other.presets.every((p) => p.needsKey));
});

test("the page chooses: saved provider, then the server, then a free local model", () => {
  const ollama = { id: "ollama", baseUrl: "http://localhost:11434/v1", model: "gemma", needsKey: false };
  const groq = { id: "groq", baseUrl: "https://groq/v1", model: "oss", needsKey: true };
  const info = { server: { model: "x" }, presets: [ollama, groq] };

  assert.deepEqual(connectionFor({}, info), { id: "server", ready: true, llm: undefined });
  assert.deepEqual(connectionFor({}, { ...info, server: null }), { id: "ollama", ready: true, llm: { baseUrl: ollama.baseUrl, model: "gemma", apiKey: "" } });
  assert.deepEqual(connectionFor({}, { server: null, presets: [groq] }), { id: "", ready: false, llm: undefined });

  const saved = { id: "groq", options: { groq: { apiKey: " k ", model: "" }, custom: { baseUrl: "http://gpu/v1", model: "m" } } };
  assert.deepEqual(connectionFor(saved, info).llm, { baseUrl: groq.baseUrl, model: "oss", apiKey: "k" });
  assert.equal(connectionFor({ id: "groq" }, info).ready, false, "never falls back to the server's paid key");
  assert.deepEqual(connectionFor({ ...saved, id: "custom" }, info), { id: "custom", ready: true, llm: { baseUrl: "http://gpu/v1", model: "m", apiKey: "" } });
  assert.equal(connectionFor({ id: "custom" }, info).ready, false);
  assert.equal(connectionFor({ id: "ollama", options: saved.options }, info).llm.apiKey, "", "a key only goes to its own provider");
});

test("the key of a custom URL is dropped when the URL changes", () => {
  let saved = withOption({ options: {} }, "custom", "baseUrl", "https://a.test/v1");
  saved = withOption(saved, "custom", "apiKey", "k");
  assert.equal(withOption(saved, "custom", "model", "m").options.custom.apiKey, "k");
  assert.equal(withOption(saved, "custom", "baseUrl", "https://a.test/v1").options.custom.apiKey, "k");
  assert.equal(withOption(saved, "custom", "baseUrl", "https://b.test/v1").options.custom.apiKey, "");
});

test("local presets are off on shared servers, and LOCAL_MODELS decides otherwise", () => {
  const local = (env) => loadConfig(env).localModels;
  assert.equal(local({}), true);
  assert.equal(local({ HOST: "0.0.0.0" }), false);
  assert.equal(local({ TRUST_PROXY: "1" }), false);
  assert.equal(local({ HOST: "0.0.0.0", LOCAL_MODELS: "true" }), true);
  assert.equal(local({ LOCAL_MODELS: "false" }), false);
  assert.equal(local({ VERCEL: "1", LOCAL_MODELS: "true" }), false);
});

test("Groq models get no reasoning parameters, which some of them reject", () => {
  const { params } = resolveConnection({ baseUrl: "https://api.groq.com/openai/v1", model: "m" }, loadConfig({}));
  assert.deepEqual(params, { max_completion_tokens: 2000 });
});
