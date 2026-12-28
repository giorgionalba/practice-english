import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig } from "../lib/config.js";
import { connectionFor } from "../public/js/llm.js";
import { ask, assertError, readEvents, sleep, startApp, user } from "./helpers.js";

const skip = process.platform === "win32" && "the fakes are Unix scripts";
const REPLY = ["Nice!\n---\n", "✏️ Better: I have a dog.\n💡 Why: ñ"];

/** Writes fake CLIs. Each one is a Node script that can use `args`, `stdin`, `line(object)` and `call(extra)`. */
function fakeClis(t, scripts) {
  const dir = mkdtempSync(path.join(tmpdir(), "pe-fake-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const calls = path.join(dir, "calls.jsonl");
  for (const [name, body] of Object.entries(scripts)) {
    writeFileSync(path.join(dir, name), `#!${process.execPath}
const fs = require("node:fs"), args = process.argv.slice(2);
const isStatus = ["auth status", "login status", "models", "features list"].includes(args.join(" "));
const stdin = isStatus ? "" : fs.readFileSync(0, "utf8");
const line = (o) => fs.writeSync(1, JSON.stringify(o) + "\\n");
const call = (extra) => fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ pid: process.pid, args, stdin, env: process.env, cwd: process.cwd(), ...extra }) + "\\n");
${body}`, { mode: 0o755 });
  }
  return { dir, calls: () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []) };
}

const CLAUDE = `
if (isStatus) { line({ loggedIn: true, authMethod: "claude.ai" }); process.exit(0); }
call();
const delta = (text) => line({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
line({ type: "system", subtype: "init" });
${REPLY.map((text) => `delta(${JSON.stringify(text)});`).join("\n")}
line({ type: "assistant", message: { content: [{ type: "text", text: "the whole text again" }] } });
line({ type: "result", subtype: "success", is_error: false, stop_reason: "end_turn", result: "the whole text again" });`;
const CODEX = `
if (args[0] === "login") { console.error("Logged in using ChatGPT"); process.exit(0); }
if (args[0] === "features") { console.log("shell_tool   stable   true\\nview_image   stable   true"); process.exit(0); }
call();
line({ type: "item.completed", item: { type: "agent_message", phase: "commentary", text: "Let me think" } });
line({ type: "item.completed", item: { type: "agent_message", phase: "final_answer", text: ${JSON.stringify(REPLY.join(""))} } });
line({ type: "turn.completed", usage: {} });`;
const GROK = `
if (isStatus) { console.log("You are logged in with grok.com."); process.exit(0); }
call({ prompt: fs.readFileSync(args[args.indexOf("--prompt-file") + 1], "utf8") });
process.stdout.write(${JSON.stringify(REPLY.join(""))});`;
const AGY = `
if (isStatus) { console.log("gemini-helium-low"); process.exit(0); }
call();
const step = (state, text_delta) => line({ event: "step_update", step_update: { state, step_type: "agent_response", text_delta } });
line({ event: "init", init: {} });
step("ACTIVE", ${JSON.stringify(REPLY[0])}); step("DONE", ${JSON.stringify(REPLY[1])});
line({ event: "result", result: { status: "SUCCESS", response: "the whole text again" } });`;
const PLAIN = `call(); process.stdout.write(${JSON.stringify(REPLY.join(""))});`;

async function startCli(t, scripts, overrides = {}) {
  const fake = fakeClis(t, scripts);
  const app = await startApp(t, { apiKey: "", sessionSecret: "s", cliDirs: [fake.dir], ...overrides });
  const cookie = await app.login();
  const headers = { Cookie: cookie };
  const chat = (cli, body = {}, options = {}) =>
    fetch(`${app.url}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers, ...options.headers },
      body: JSON.stringify({ ...ask(), llm: { cli }, ...body }),
      signal: options.signal,
    });
  const info = async (extra) => (await fetch(`${app.url}/api/llm`, { headers: { ...headers, ...extra } })).json();
  return { ...app, ...fake, chat, info };
}
const text = async (res) => {
  assert.equal(res.status, 200);
  const events = await readEvents(res);
  assert.deepEqual(events.at(-1), { done: true });
  return events.map((e) => e.delta ?? "").join("");
};

test("every CLI answers with the format that the page parses", { skip }, async (t) => {
  const app = await startCli(t, { claude: CLAUDE, codex: CODEX, grok: GROK, agy: AGY, mine: PLAIN }, { command: ["mine", "--flag", "a b; $(x)"] });
  for (const cli of ["claude", "codex", "grok", "agy", "command"]) assert.equal(await text(await app.chat(cli)), REPLY.join(""), cli);
  assert.equal(app.calls().length, 5);
});

test("the prompt arrives whole: instructions, conversation and text files", { skip }, async (t) => {
  const app = await startCli(t, { claude: CLAUDE, codex: CODEX, grok: GROK, agy: AGY, mine: PLAIN }, { command: ["mine"] });
  const messages = [user("Hello $(touch x) `id` --flag"), { role: "assistant", content: "Hi! How are you?" }, user("I am agree")];
  const documents = [{ name: "a.txt", mime: "text/plain", data: Buffer.from("DOC-TEXT").toString("base64") }];
  for (const cli of ["claude", "codex", "grok", "agy", "command"]) await text(await app.chat(cli, { messages, documents }));
  for (const { args, stdin, prompt = "" } of app.calls()) {
    const all = JSON.stringify([args, stdin, prompt]);
    for (const part of ["friendly English tutor", "Better:", "DOC-TEXT", "$(touch x) `id` --flag", "How are you?", "I am agree"]) assert.ok(all.includes(part), part);
  }
  const claude = app.calls()[0];
  assert.match(claude.stdin, /I am agree$/);
  assert.ok(!JSON.stringify(claude.args).includes("DOC-TEXT"), "what the learner writes is not visible in the process list");
});

test("CLIs run without tools, in an empty temporary folder, and without the server's secrets", { skip }, async (t) => {
  process.env.PE_TEST_SECRET = "SENTINEL";
  t.after(() => delete process.env.PE_TEST_SECRET);
  const app = await startCli(t, { claude: CLAUDE, codex: CODEX, grok: GROK, agy: AGY });
  for (const cli of ["claude", "codex", "grok", "agy"]) await text(await app.chat(cli));
  const [claude, codex, grok, agy] = app.calls();
  for (const call of [claude, codex, grok, agy]) {
    assert.doesNotMatch(JSON.stringify(call.env), /SENTINEL/);
    assert.notEqual(call.cwd, process.cwd());
    assert.ok(call.env.HOME, "the CLI finds its own login");
  }
  const has = (call, ...part) => assert.ok(call.args.join("\n").includes(part.join("\n")), `${part} in ${call.args}`);
  has(claude, "--tools", "");
  has(claude, "--restricted");
  has(claude, "--strict-mcp-config");
  has(codex, "-s", "read-only");
  has(codex, "--disable", "shell_tool");
  assert.ok(!codex.args.includes("hooks"), "only disables features that this version has");
  has(grok, "--sandbox", "strict");
  has(grok, "--deny", "Bash");
  assert.match(agy.args.join(" "), /--sandbox .*"command\(\*\)"/);
  await sleep(100);
  for (const { cwd } of app.calls()) assert.equal(existsSync(cwd), false, "the folder is deleted");
});

test("the model is optional and cannot become another argument", { skip }, async (t) => {
  const app = await startCli(t, { claude: CLAUDE });
  await text(await app.chat("claude", { llm: { cli: "claude", model: "opus" } }));
  assert.equal(app.calls()[0].args[app.calls()[0].args.indexOf("--model") + 1], "opus");
  for (const model of ["--dangerously-skip-permissions", "a b", 1, "x".repeat(200)]) {
    await assertError(assert, await app.chat("claude", { llm: { cli: "claude", model } }), 400, "bad_request");
  }
  for (const cli of ["nope", "../claude", 1, "constructor"]) await assertError(assert, await app.chat(cli), 400, "bad_request");
  assert.equal(app.calls().length, 1);
});

test("images and PDFs are refused with their own error", { skip }, async (t) => {
  const app = await startCli(t, { claude: CLAUDE });
  for (const mime of ["image/png", "application/pdf"]) {
    await assertError(assert, await app.chat("claude", { documents: [{ name: "a", mime, data: "aGk=" }] }), 400, "llm_files");
  }
  assert.equal(app.calls().length, 0);
});

test("failures say what to fix, and the log has no text from the CLI", { skip }, async (t) => {
  const claude = (body) => ({ claude: `if (isStatus) process.exit(1); ${body}` });
  const result = (error) => `line({ type: "result", is_error: true, result: ${JSON.stringify(error)} }); process.exit(1);`;
  const cases = [
    [claude(result("Not logged in · Please run /login SENTINEL")), 502, "llm_cli_login"],
    [claude(result("You've hit your usage limit · resets 3pm SENTINEL")), 429, "llm_quota"],
    [claude(`console.error("error: unknown option SENTINEL"); process.exit(1);`), 502, "llm_cli"],
    [claude(`process.exit(0);`), 502, "llm_cli"],
    [{}, 502, "llm_cli_missing"],
  ];
  for (const [scripts, status, code] of cases) {
    const app = await startCli(t, scripts);
    await assertError(assert, await app.chat("claude"), status, code);
    const logged = JSON.stringify(console.error.mock.calls.map((c) => c.arguments.map(String)));
    assert.match(logged, new RegExp(code));
    assert.doesNotMatch(logged, /SENTINEL/);
  }
});

test("a timeout or a client that leaves kills the CLI and what it started", { skip, timeout: 8000 }, async (t) => {
  const stuck = `const child = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
call({ child: child.pid }); process.on("SIGTERM", () => {}); setInterval(() => {}, 1000);`;
  const alive = (pid) => { try { return process.kill(pid, 0); } catch { return false; } };
  const allDead = async (app) => {
    const { pid, child } = app.calls()[0];
    for (let i = 0; i < 60 && (alive(pid) || alive(child)); i++) await sleep(50);
    assert.deepEqual([alive(pid), alive(child)], [false, false]);
  };
  const limits = { firstToken: 30_000, idle: 30_000, total: 30_000 };

  const slow = await startCli(t, { claude: stuck }, { slowTimeouts: { ...limits, firstToken: 600 } });
  await assertError(assert, await slow.chat("claude"), 504, "timeout");
  await allDead(slow);

  const left = await startCli(t, { claude: stuck }, { slowTimeouts: limits });
  const controller = new AbortController();
  left.chat("claude", {}, { signal: controller.signal }).catch(() => {});
  while (!left.calls().length) await sleep(20);
  controller.abort();
  await allDead(left);
});

test("the page learns which CLIs are ready, need a login or are missing", { skip }, async (t) => {
  const { info, url } = await startCli(t, { claude: CLAUDE, codex: `if (isStatus) { console.log("Not logged in"); process.exit(1); }`, mine: PLAIN }, { command: ["mine"] });
  const state = Object.fromEntries((await info()).clis.map((c) => [c.id, c.status]));
  assert.deepEqual(state, { claude: "ready", codex: "login", agy: "missing", grok: "missing", command: "ready" });
  await assertError(assert, await fetch(`${url}/api/llm`), 401, "auth");

  const byKey = await startCli(t, { codex: `console.log("Logged in using an API key - sk-xxx");` });
  assert.equal((await byKey.info()).clis.find((c) => c.id === "codex").status, "login", "an API key is billed apart from the plan");
});

test("at most three CLIs answer at once, and login checks do not count", { skip }, async (t) => {
  const slowCheck = `if (isStatus) { setTimeout(() => {}, 500); } else {`;
  const app = await startCli(t, { claude: `${slowCheck}${CLAUDE}}`, codex: `${slowCheck}}`, grok: `${slowCheck}}`, agy: `${slowCheck}}`, mine: "call(); setInterval(() => {}, 1000);" }, { command: ["mine"] });
  const checking = app.info();
  await sleep(100);
  await text(await app.chat("claude"));
  await checking;
  const controller = new AbortController();
  for (let i = 0; i < 3; i++) app.chat("command", {}, { signal: controller.signal }).catch(() => {});
  while (app.calls().length < 4) await sleep(20);
  await assertError(assert, await app.chat("claude"), 429, "rate_limited");
  controller.abort();
});

test("CLIs are only for the computer that runs the server", { skip }, async (t) => {
  for (const env of [{ VERCEL: "1" }, { HOST: "0.0.0.0" }, { HOST: "192.168.0.2" }, { TRUST_PROXY: "1" }]) assert.equal(loadConfig(env).local, false, JSON.stringify(env));
  for (const env of [{}, { HOST: "localhost" }, { HOST: "::1" }]) assert.equal(loadConfig(env).local, true, JSON.stringify(env));
  assert.equal(loadConfig({}).host, "127.0.0.1");

  const shared = await startCli(t, { claude: CLAUDE }, { local: false });
  assert.deepEqual((await shared.info()).clis, []);
  await assertError(assert, await shared.chat("claude"), 400, "llm_cli_local");

  const local = await startCli(t, { claude: CLAUDE }); // reached through a tunnel such as ngrok
  assert.deepEqual((await local.info({ "X-Forwarded-For": "1.2.3.4" })).clis, []);
  await assertError(assert, await local.chat("claude", {}, { headers: { "X-Forwarded-For": "1.2.3.4" } }), 400, "llm_cli_local");
  assert.equal(local.calls().length + shared.calls().length, 0);
});

test("LLM_COMMAND is a list of arguments, never a shell line", () => {
  const command = (LLM_COMMAND) => loadConfig({ LLM_COMMAND }).command;
  assert.deepEqual(command('["my-cli", "-p", "two words"]'), ["my-cli", "-p", "two words"]);
  assert.deepEqual(command("my-cli  -p"), ["my-cli", "-p"]);
  for (const bad of ["", "[", "[]", '["a", 1]', '{"a":1}']) assert.equal(command(bad), null, bad);
});

test("the page never starts using a subscription by itself", () => {
  const cli = (status) => ({ id: "claude", name: "Claude", status });
  const ollama = { id: "ollama", baseUrl: "u", model: "m", needsKey: false };
  const info = { server: null, presets: [ollama], clis: [cli("ready")] };
  assert.deepEqual(connectionFor({}, info), { id: "", ready: false, llm: undefined });
  assert.equal(connectionFor({}, { ...info, clis: [cli("missing")] }).id, "ollama");
  const saved = { id: "cli:claude", options: { "cli:claude": { model: "opus" } } };
  assert.deepEqual(connectionFor(saved, info), { id: "cli:claude", ready: true, llm: { cli: "claude", model: "opus" } });
  assert.equal(connectionFor(saved, { ...info, clis: [cli("login")] }).ready, false);
});
