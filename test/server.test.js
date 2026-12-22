import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CACHE, SECURITY_HEADERS } from "../lib/app.js";
import { assertError, startApp } from "./helpers.js";

test("pages and API send the security headers", async (t) => {
  const { url } = await startApp(t);
  for (const path of ["/", "/api/health", "/api/me", "/missing"]) {
    const res = await fetch(url + path);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) assert.equal(res.headers.get(name), value, `${path} ${name}`);
    assert.equal(res.headers.get("x-powered-by"), null);
    if (path.startsWith("/api")) assert.equal(res.headers.get("cache-control"), "no-store");
  }
});

test("static files revalidate with an ETag", async (t) => {
  const { url } = await startApp(t);
  const res = await fetch(`${url}/`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), CACHE.default);
  // fetch would add "Cache-Control: no-cache", which means "send it again anyway"
  const headers = { "If-None-Match": res.headers.get("etag"), "Cache-Control": "max-age=0" };
  const again = await fetch(`${url}/`, { headers });
  assert.equal(again.status, 304);
  const font = await fetch(`${url}/fonts/rosario.woff2`, { method: "HEAD" });
  if (font.ok) assert.equal(font.headers.get("cache-control"), CACHE.fonts);
});

test("health and unknown routes", async (t) => {
  const { url } = await startApp(t);
  const health = await fetch(`${url}/api/health`);
  assert.deepEqual([health.status, await health.json()], [200, { ok: true }]);
  await assertError(assert, await fetch(`${url}/api/nope`), 404, "not_found");
  assert.equal((await fetch(`${url}/%E0%A4%A`)).status, 404);
});

test("vercel.json repeats the headers of the app", () => {
  const { headers } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const headersFor = (source) => Object.fromEntries(headers.find((h) => h.source === source).headers.map((h) => [h.key, h.value]));
  assert.deepEqual(headersFor("/(.*)"), SECURITY_HEADERS);
  assert.deepEqual(headersFor("/fonts/(.*)"), { "Cache-Control": CACHE.fonts });
});

test("server.js exports the app and does not listen when imported", async () => {
  // Set before the import: dotenv never replaces existing variables.
  Object.assign(process.env, { APP_PASSWORD: "x", OPENROUTER_API_KEY: "x", SESSION_SECRET: "", TRUST_PROXY: "", OPENROUTER_BASE_URL: "" });
  const { default: app } = await import("../server.js");
  assert.equal(typeof app, "function");
  assert.equal(app.get("trust proxy"), false);
  // If it were listening, this process would never end.
});
