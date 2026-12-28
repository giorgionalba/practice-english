import { spawn } from "node:child_process";
import { accessSync, constants, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ApiError } from "./errors.js";

/**
 * Official command-line programs that answer with the plan their user already pays for.
 * The app starts the program the user installed and signed in to; it never sees the credentials.
 * They are coding agents, so each one runs without tools (or with all of them denied) in an empty folder.
 *
 * - `status`: arguments that tell whether it is signed in, and `ready(output, exitCode)`, which reads the answer.
 * - `run(request)`: `{ args, stdin }`, with request = { system, prompt, model, dir, features }.
 * - `read(event)`: turns one JSON line of the output into `{ delta }`, `{ done }` or `{ error }`. Without it, the output is plain text.
 * Flags checked in December 2026 with Claude Code 2.1.357, Codex 0.180.0, Antigravity CLI 1.6.4 and Grok 1.0.121 and 2.0.25.
 */
const ADAPTERS = [
  {
    id: "claude", name: "Claude", bin: "claude", env: ["CLAUDE_CONFIG_DIR"], model: "sonnet",
    login: "claude auth login", url: "https://code.claude.com/docs/en/setup",
    status: ["auth", "status"],
    ready(output) {
      const { loggedIn, authMethod } = parse(output) ?? {};
      return loggedIn === true && !/api|console/i.test(authMethod); // those are billed apart from the plan
    },
    run: ({ system, prompt, model }) => ({
      args: ["-p", "--restricted", "--strict-mcp-config", "--tools", "", "--disable-slash-commands", "--no-session-persistence",
        "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--model", model || "sonnet", "--system-prompt", system],
      stdin: prompt,
    }),
    read(event) {
      if (event.type === "stream_event" && event.event?.delta?.type === "text_delta") return { delta: event.event.delta.text };
      if (event.type !== "result") return null;
      return event.is_error ? { error: event.result } : { done: true, truncated: event.stop_reason === "max_tokens" };
    },
  },
  {
    id: "codex", name: "ChatGPT", bin: "codex", env: ["CODEX_HOME"], model: "",
    login: "codex login", url: "https://developers.openai.com/codex/cli",
    status: ["login", "status"],
    ready: (output, code) => code === 0 && /ChatGPT/i.test(output),
    features: ["features", "list"], // naming one that this version doesn't have is an error
    run: ({ system, prompt, model, dir, features }) => ({
      args: ["exec", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "-s", "read-only", "-C", dir,
        ...CODEX_TOOLS.filter((name) => features.includes(name)).flatMap((name) => ["--disable", name]),
        ...Object.entries({ approval_policy: "never", web_search: "disabled", model_reasoning_effort: "low", developer_instructions: system })
          .flatMap(([key, value]) => ["-c", `${key}=${JSON.stringify(value)}`]),
        ...(model ? ["--model", model] : []), "-"],
      stdin: prompt,
    }),
    read(event) {
      const { item } = event;
      if (event.type === "item.completed" && item?.type === "agent_message" && item.phase !== "commentary") return { delta: item.text };
      if (event.type === "turn.failed") return { error: event.error?.message };
      return event.type === "turn.completed" ? { done: true } : null;
    },
  },
  {
    id: "agy", name: "Google (Antigravity)", bin: "agy", env: [], model: "",
    login: "agy login", url: "https://antigravity.google/download",
    status: ["models"], // fails when signed out
    ready: (output, code) => code === 0,
    run: ({ system, prompt, model }) => ({
      args: ["--no-server", "--sandbox", "--disable-slash-commands", "--settings", AGY_SETTINGS, "--input-format", "stream-json", "--output-format", "stream-json",
        ...(model ? ["--model", model] : [])],
      stdin: `${JSON.stringify({ event: "user", message: { content: `${system}\n\n${prompt}` } })}\n`,
    }),
    read({ event, step_update: step, result }) {
      if (event === "step_update" && step?.step_type === "agent_response" && step.text_delta) return { delta: step.text_delta };
      if (event !== "result") return null;
      return result?.status === "SUCCESS" ? { done: true } : { error: result?.error };
    },
  },
  {
    id: "grok", name: "Grok", bin: "grok", env: ["GROK_HOME"], model: "",
    login: "grok login", url: "https://docs.grok.com/build/overview",
    status: ["models"],
    ready: (output) => /^You are logged in/m.test(output),
    run: ({ system, prompt, model, dir }) => {
      const file = path.join(dir, "prompt.txt");
      writeFileSync(file, prompt, { mode: 0o600 });
      return {
        args: ["--no-auto-update", "--verbatim", "--no-memory", "--no-subagents", "--no-plan", "--disable-web-search", "--permission-mode", "dontAsk", "--sandbox", "strict",
          ...["Bash", "Edit", "Read", "Grep", "MCPTool", "WebFetch", "WebSearch"].flatMap((tool) => ["--deny", tool]),
          "--max-turns", "1", "--output-format", "plain", ...(model ? ["--model", model] : []), "--system-prompt-override", system, "--prompt-file", file],
        stdin: "",
      };
    },
  },
];
const CODEX_TOOLS = ["shell_tool", "unified_exec", "apps", "browser_use", "browser_use_external", "computer_use", "image_generation", "multi_agent",
  "plugins", "hooks", "memories", "goals", "tool_suggest", "view_image", "code_mode_host"];
const AGY_SETTINGS = JSON.stringify({ permissions: { deny: ["command(*)", "read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)", "download_url(*)", "mcp(*)"] } });

/** The user's own command (LLM_COMMAND): it reads everything on stdin and writes the reply on stdout. */
const customAdapter = ([bin, ...args], name) => ({
  id: "command", name: name || path.basename(bin), bin, env: [],
  run: ({ system, prompt }) => ({ args, stdin: `${system}\n\n${prompt}` }),
});
const adapters = (config) => [...ADAPTERS, ...(config.command ? [customAdapter(config.command, config.commandName)] : [])];

// ---------- finding them ----------

function findBin(bin, dirs) {
  for (const file of path.isAbsolute(bin) ? [bin] : dirs.map((dir) => path.join(dir, bin)).flatMap((f) => (process.platform === "win32" ? [`${f}.exe`] : [f]))) {
    try {
      accessSync(file, constants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch { /* not here */ }
  }
  return "";
}

/** Which CLIs are installed and signed in to a plan. */
export async function describeClis(config) {
  return Promise.all(adapters(config).map(async (adapter) => {
    const { id, name, model = "", login = "", url = "" } = adapter;
    const bin = findBin(adapter.bin, config.cliDirs);
    let status = bin ? "ready" : "missing";
    if (bin && adapter.status) {
      const { output, code } = await capture(bin, adapter.status, adapter, config);
      if (!adapter.ready(output, code)) status = "login";
    }
    return { id, name, model, login, url, status };
  }));
}

/** Runs a quick command that needs no input. Never throws. */
function capture(bin, args, adapter, config) {
  return new Promise((resolve) => {
    let output = "";
    const dir = tempDir();
    const child = start(bin, args, dir, adapter, config);
    const timer = setTimeout(() => stop(child, config), 10_000);
    child.stdin.end();
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => (output = (output + text).slice(0, 100_000)));
    const finish = (code) => {
      clearTimeout(timer);
      stop(child, config);
      resolve({ output, code });
    };
    child.on("error", () => finish(null)).on("close", finish);
  });
}

// ---------- processes ----------

// Only what a CLI needs to find its login and reach the network: no keys or passwords of this server.
const ENV = ["HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "LC_CTYPE", "TMPDIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
  "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS",
  "SystemRoot", "SystemDrive", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "ProgramData", "TEMP", "TMP", "ComSpec", "PATHEXT"];
const MAX_CHATS = 3;
let chats = 0;
const running = new Map(); // child -> its folder
const isWindows = process.platform === "win32";
process.on("exit", () => {
  for (const [child, dir] of running) {
    signalAll(child, "SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
});

const tempDir = () => mkdtempSync(path.join(tmpdir(), "practice-english-"));

function start(bin, args, dir, adapter, config) {
  const env = { PATH: config.cliDirs.join(path.delimiter), NO_COLOR: "1", TERM: "dumb" };
  for (const name of [...ENV, ...adapter.env]) if (process.env[name] !== undefined) env[name] = process.env[name];
  // Its own process group, to be able to stop whatever it starts too.
  const child = spawn(bin, args, { cwd: dir, env, stdio: "pipe", shell: false, detached: !isWindows, windowsHide: true });
  running.set(child, dir);
  child.stdin.on("error", () => {}); // it may exit without reading
  return child;
}

function signalAll(child, signal) {
  try {
    if (isWindows) child.kill(signal);
    else if (child.pid) process.kill(-child.pid, signal);
  } catch { /* already gone */ }
}

/** Ends the CLI and its children, first politely, and deletes its folder. */
function stop(child, { killAfterMs = 1000 } = {}) {
  const dir = running.get(child);
  if (dir === undefined) return;
  signalAll(child, "SIGTERM");
  const clean = () => {
    signalAll(child, "SIGKILL");
    running.delete(child);
    rmSync(dir, { recursive: true, force: true, maxRetries: 2 });
  };
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) clean();
  else {
    const timer = setTimeout(clean, killAfterMs);
    child.once("exit", () => { clearTimeout(timer); clean(); });
  }
}

// ---------- chat ----------

/** Checks the learner's choice `{ cli, model }`. */
export function resolveCli({ cli, model = "" }, config) {
  if (!config.local) throw new ApiError("llm_cli_local");
  const adapter = adapters(config).find(({ id }) => id === cli);
  // It becomes an argument, so it cannot look like an option.
  if (!adapter || typeof model !== "string" || !/^(?:[\w~][\w.:/@[\]-]{0,99})?$/.test(model)) throw new ApiError("bad_request");
  return { own: true, adapter, model, config, timeouts: config.slowTimeouts };
}

/** The messages as one text: a CLI takes a single prompt. */
function toPrompt(history) {
  const last = history.at(-1).content;
  if (history.length === 1) return last;
  const turns = history.slice(0, -1).map((m) => `${m.role === "user" ? "Learner" : "Tutor"}: ${m.content}`);
  return `The conversation so far:\n<conversation>\n${turns.join("\n\n")}\n</conversation>\n\nAnswer this LAST message of the learner, and correct only this one:\n${last}`;
}

/** Same contract as streamCompletion: yields `{ delta }` objects, then one `{ done: true, truncated }`. */
export async function* streamCli(options) {
  if (chats >= MAX_CHATS) throw new ApiError("rate_limited", "too many CLIs at once");
  chats++;
  try {
    yield* runChat(options);
  } finally {
    chats--;
  }
}

async function* runChat({ connection, messages, signal, onActivity }) {
  const { adapter, model, config } = connection;
  const bin = findBin(adapter.bin, config.cliDirs);
  if (!bin) throw new ApiError("llm_cli_missing", adapter.id);
  const features = adapter.features ? (await capture(bin, adapter.features, adapter, config)).output.split("\n").map((l) => l.split(/\s/)[0]) : [];
  signal.throwIfAborted();

  const dir = tempDir();
  const [{ content: system }, ...history] = messages;
  const { args, stdin } = adapter.run({ system, prompt: toPrompt(history), model, dir, features });
  const child = start(bin, args, dir, adapter, config);
  const exited = new Promise((resolve) => child.once("error", () => resolve(null)).once("exit", resolve));
  const onAbort = () => { stop(child, config); child.stdout.destroy(); };
  signal.addEventListener("abort", onAbort, { once: true });

  let errors = ""; // only used to classify the failure: it may repeat what the learner wrote
  child.stderr.setEncoding("utf8").on("data", (text) => (errors = (errors + text).slice(-10_000)));
  child.stdin.end(stdin);
  try {
    for await (const event of adapter.read ? jsonEvents(child.stdout, adapter, onActivity) : textEvents(child.stdout, onActivity)) {
      if ("error" in event) throw failure(adapter, event.error, "error event");
      yield event.done ? { done: true, truncated: Boolean(event.truncated) } : event;
      if (event.done) return;
    }
    signal.throwIfAborted();
    const code = await exited;
    if (code !== 0 || adapter.read) throw failure(adapter, errors, `exit code ${code}`);
    yield { done: true, truncated: false };
  } catch (err) {
    throw signal.aborted ? signal.reason : err;
  } finally {
    signal.removeEventListener("abort", onAbort);
    stop(child, config);
  }
}

async function* textEvents(stdout, onActivity) {
  for await (const delta of stdout.setEncoding("utf8")) {
    onActivity();
    yield { delta };
  }
}

async function* jsonEvents(stdout, adapter, onActivity) {
  let buffer = "";
  for await (const text of stdout.setEncoding("utf8")) {
    onActivity();
    const lines = (buffer + text).split("\n");
    buffer = lines.pop();
    if (buffer.length > 5_000_000) throw new ApiError("llm_cli", `${adapter.id} line too long`);
    for (const line of lines) {
      const event = parse(line);
      const out = event && adapter.read(event);
      if (out && out.delta !== "") yield out;
    }
  }
}

function parse(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null; // notices mixed with the output
  }
}

function failure(adapter, message, detail) {
  const text = String(message ?? "");
  const code = /\b(limit|quota|credits?)\b/i.test(text) ? "llm_quota" : /log(ged)? ?in|sign(ed)? ?in|authenti|unauthorized|\b401\b/i.test(text) ? "llm_cli_login" : "llm_cli";
  return new ApiError(code, `${adapter.id}: ${detail}`);
}
