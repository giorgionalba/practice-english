import http from "node:http";
import express from "express";
import { setupApp } from "../lib/app.js";
import { loadConfig } from "../lib/config.js";

export const PASSWORD = "correct horse";

function listen(t, handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, "127.0.0.1", () => {
      t.after(() => {
        server.closeAllConnections();
        return new Promise((done) => server.close(done));
      });
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });
}

/** Starts the app with test values. It never reads .env. */
export async function startApp(t, overrides = {}) {
  const config = {
    ...loadConfig({ APP_PASSWORD: PASSWORD, OPENROUTER_API_KEY: "test-key", OPENROUTER_BASE_URL: "http://127.0.0.1:1" }),
    loginDelayMs: 0,
    killAfterMs: 100,
    cliDirs: [], // never the real CLIs of whoever runs the tests
    ...overrides,
  };
  t.mock.method(console, "error", () => {}); // expected failures are logged
  const url = await listen(t, setupApp(express(), config));

  const post = (path, body, headers = {}) =>
    fetch(url + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const login = async (headers) => {
    const res = await post("/api/login", { password: PASSWORD }, headers);
    return res.headers.get("set-cookie").split(";")[0];
  };
  return { url, post, login };
}

/** App + fake OpenRouter. `reply(res, req)` writes the upstream response. */
export async function startChat(t, reply, overrides = {}) {
  const requests = [];
  const baseUrl = await listen(t, async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({ url: req.url, headers: req.headers, body: JSON.parse(body) });
    await reply(res, req);
  });
  const app = await startApp(t, { baseUrl, ...overrides });
  const cookie = await app.login();
  const chat = (body, options = {}) =>
    fetch(`${app.url}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: typeof body === "string" ? body : JSON.stringify(body),
      ...options,
    });
  return { ...app, chat, cookie, requests, upstream: baseUrl };
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const user = (content) => ({ role: "user", content });
export const ask = (content = "I has a dog") => ({ messages: [user(content)] });
export const chunk = (content, finish_reason = null) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason }] })}\n\n`;
export const startSse = (res) => res.writeHead(200, { "Content-Type": "text/event-stream" });
export const replyWith = (...parts) => (res) => {
  startSse(res);
  res.end(parts.join(""));
};

/** Reads one of our own event streams into a list of events. */
export async function readEvents(res) {
  const text = await res.text();
  return text.split("\n\n").filter(Boolean).map((event) => JSON.parse(event.replace(/^data: /, "")));
}

export async function assertError(assert, res, status, code) {
  assert.deepEqual([res.status, await res.json()], [status, { error: code }]);
}
