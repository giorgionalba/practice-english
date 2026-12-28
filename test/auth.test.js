import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig } from "../lib/config.js";
import { fillLocalSecrets } from "../lib/local.js";
import { RateLimiter, clientKey } from "../lib/rate-limit.js";
import { PASSWORD, assertError, startApp } from "./helpers.js";

test("login gives a session that opens /api/me, and logout clears it", async (t) => {
  const { url, post } = await startApp(t);
  await assertError(assert, await fetch(`${url}/api/me`), 401, "auth");

  const res = await post("/api/login", { password: PASSWORD });
  assert.deepEqual([res.status, await res.json()], [200, { ok: true }]);
  const setCookie = res.headers.get("set-cookie");
  assert.match(setCookie, /; HttpOnly; SameSite=Strict; Path=\/; Max-Age=2592000$/);

  const me = await fetch(`${url}/api/me`, { headers: { Cookie: `other=1; ${setCookie.split(";")[0]}` } });
  assert.deepEqual([me.status, await me.json()], [200, { ok: true }]);

  const out = await post("/api/logout", {});
  assert.equal(out.status, 200);
  assert.match(out.headers.get("set-cookie"), /=; .*Max-Age=0/);
});

test("malformed, forged and expired cookies are just unauthenticated", async (t) => {
  const { url, login } = await startApp(t);
  const [name, value] = (await login()).split("=");
  const signature = value.split(".")[1];
  for (const bad of ["%", "%E0%A4%A", "", ".", "abc.def", `9999999999.${signature}`, `1.${signature}`, `${value}0`, value.split(".")[0]]) {
    const res = await fetch(`${url}/api/me`, { headers: { Cookie: `${name}=${bad}` } });
    await assertError(assert, res, 401, "auth");
  }
});

test("a session stops working when the password changes, even with SESSION_SECRET", async (t) => {
  const before = await startApp(t, { sessionSecret: "s" });
  const after = await startApp(t, { sessionSecret: "s", password: "new" });
  const res = await fetch(`${after.url}/api/me`, { headers: { Cookie: await before.login() } });
  await assertError(assert, res, 401, "auth");
});

test("without APP_PASSWORD everything stays closed", async (t) => {
  const { url, post } = await startApp(t, { password: "" });
  await assertError(assert, await post("/api/login", { password: "" }), 500, "not_configured");
  await assertError(assert, await fetch(`${url}/api/me`), 401, "auth");
  await assertError(assert, await post("/api/chat", {}), 401, "auth");
});

test("login rejects invalid bodies", async (t) => {
  const { url, post } = await startApp(t);
  await assertError(assert, await fetch(`${url}/api/login`, { method: "POST" }), 400, "bad_request");
  for (const body of ["{bad", "null", "[]", "{}", '{"password":1}']) {
    await assertError(assert, await post("/api/login", body), 400, "bad_request");
  }
  await assertError(assert, await post("/api/login", { password: "x".repeat(5000) }), 413, "too_large");
});

test("five wrong passwords block the login, also when sent in parallel", async (t) => {
  const { post } = await startApp(t);
  const results = await Promise.all(Array.from({ length: 8 }, () => post("/api/login", { password: "no" })));
  assert.deepEqual(results.map((r) => r.status).sort(), [401, 401, 401, 401, 401, 429, 429, 429]);
  const res = await post("/api/login", { password: PASSWORD });
  assert.ok(Number(res.headers.get("retry-after")) > 0);
  await assertError(assert, res, 429, "too_many_attempts");
});

test("X-Forwarded-* only counts when a proxy is trusted", async (t) => {
  const from = (ip) => ({ "X-Forwarded-For": ip, "X-Forwarded-Proto": "https" });
  const attempt = async (app, i) => (await app.post("/api/login", { password: "no" }, from(`10.0.0.${i}`))).status;

  const direct = await startApp(t);
  for (let i = 0; i < 5; i++) assert.equal(await attempt(direct, i), 401);
  assert.equal(await attempt(direct, 9), 429, "a forged header does not avoid the limit");

  const proxied = await startApp(t, { trustProxy: 1 });
  for (let i = 0; i < 7; i++) assert.equal(await attempt(proxied, i), 401);
  const res = await proxied.post("/api/login", { password: PASSWORD }, from("10.0.0.1"));
  assert.match(res.headers.get("set-cookie"), /; Secure$/);
});

test("TRUST_PROXY values", () => {
  const parse = (env) => loadConfig(env).trustProxy;
  assert.equal(parse({}), false);
  assert.equal(parse({ VERCEL: "1" }), 1);
  assert.equal(parse({ VERCEL: "1", TRUST_PROXY: "false" }), false);
  assert.equal(parse({ TRUST_PROXY: "true" }), 1);
  assert.equal(parse({ TRUST_PROXY: "2" }), 2);
  assert.equal(parse({ TRUST_PROXY: "10.0.0.0/8" }), "10.0.0.0/8");
});

test("the rate limiter expires, resets and never grows past its limit", (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const limiter = new RateLimiter({ max: 2, windowMs: 1000, maxKeys: 3 });
  limiter.hit("a");
  assert.equal(limiter.isBlocked("a"), false);
  limiter.hit("a");
  assert.equal(limiter.isBlocked("a"), true);
  t.mock.timers.tick(1000);
  assert.equal(limiter.isBlocked("a"), false);
  for (let i = 0; i < 100; i++) limiter.hit(`ip${i}`);
  assert.equal(limiter.size, 3);
  limiter.reset("ip99");
  assert.equal(limiter.size, 2);
});

test("clientKey groups IPv6 by /64", () => {
  const key = (ip) => clientKey({ ip });
  assert.equal(key("1.2.3.4"), "1.2.3.4");
  assert.equal(key("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(key("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2");
  assert.equal(key("2001:db8:1:2::9"), "2001:db8:1:2");
  assert.equal(key("2001:db8::9"), "2001:db8:0:0");
  assert.equal(key(undefined), "unknown");
});

test("APP_PASSWORD cannot be guessed offline or through /api/me", async (t) => {
  // What the first version did without a key: the password was the only secret behind the cookie.
  const forge = (guess) => {
    const expiry = String(Math.floor(Date.now() / 1000) + 3600);
    const key = createHmac("sha256", "").update(guess).digest();
    return `practice_english_session=${expiry}.${createHmac("sha256", key).update(expiry).digest("hex")}`;
  };
  const closed = await startApp(t, { apiKey: "", sessionSecret: "" });
  await assertError(assert, await closed.post("/api/login", { password: PASSWORD }), 500, "not_configured");
  await assertError(assert, await fetch(`${closed.url}/api/me`, { headers: { Cookie: forge(PASSWORD) } }), 401, "auth");

  const { url, login } = await startApp(t, { apiKey: "", sessionSecret: "random" });
  const me = (cookie) => fetch(`${url}/api/me`, { headers: { Cookie: cookie } });
  const good = await login();
  await assertError(assert, await me(forge(PASSWORD)), 401, "auth");
  for (let i = 0; i < 29; i++) assert.equal((await me(forge(`guess${i}`))).status, 401);
  const blocked = await me(forge("one more"));
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  await assertError(assert, blocked, 429, "too_many_attempts");
  assert.equal((await me(good)).status, 429, "a right guess looks like a wrong one while blocked");
  assert.equal((await fetch(`${url}/api/me`)).status, 401, "a visitor without a cookie is not guessing");
});

test("local runs create a password and a session secret once, in a private file", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "pe-test-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = path.join(dir, "state", "local.json");
  const start = (env = {}) => fillLocalSecrets(loadConfig(env), file);

  const first = start();
  assert.ok(first.password.length >= 12 && first.sessionSecret.length >= 32);
  assert.deepEqual([start().password, start().sessionSecret], [first.password, first.sessionSecret]);
  if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(start({ APP_PASSWORD: "mine" }).password, "mine");
  assert.equal(start({ SESSION_SECRET: "s" }).sessionSecret, "s");
  for (const env of [{ VERCEL: "1" }, { HOST: "0.0.0.0" }, { TRUST_PROXY: "1" }]) {
    assert.deepEqual([start(env).password, start(env).sessionSecret], ["", ""], "deployments must set their own");
  }
});
