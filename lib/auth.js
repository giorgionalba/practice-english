import crypto from "node:crypto";
import { ApiError } from "./errors.js";
import { RateLimiter, clientKey } from "./rate-limit.js";

const COOKIE = "practice_english_session";
const MAX_AGE = 30 * 24 * 3600; // seconds

/**
 * Password login with a stateless session: the cookie is "<expiry>.<HMAC of expiry>".
 * Fail closed: without APP_PASSWORD no session is valid and nobody can log in.
 */
export function createAuth({ password, apiKey, sessionSecret, loginDelayMs }) {
  // The password is part of the key, so changing it closes every open session.
  const key = crypto.createHmac("sha256", sessionSecret || apiKey).update(password).digest();
  const sign = (value) => crypto.createHmac("sha256", key).update(value).digest("hex");
  const failures = new RateLimiter({ max: 5, windowMs: 15 * 60_000 });

  function isAuthed(req) {
    if (!password) return false;
    const match = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(readCookie(req, COOKIE));
    return Boolean(match) && Number(match[1]) > Date.now() / 1000 && safeEqual(match[2], sign(match[1]));
  }

  function setCookie(req, res, value, maxAge) {
    const secure = req.secure ? "; Secure" : "";
    res.set("Set-Cookie", `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`);
  }

  function guardLogin(req, res, next) {
    if (!password) throw new ApiError("not_configured");
    const ip = clientKey(req);
    if (failures.isBlocked(ip)) {
      res.set("Retry-After", failures.retryAfter(ip));
      throw new ApiError("too_many_attempts");
    }
    next();
  }

  return {
    require(req, res, next) {
      if (!isAuthed(req)) throw new ApiError("auth");
      next();
    },

    guardLogin,

    async login(req, res) {
      const attempt = req.body?.password;
      if (typeof attempt !== "string") throw new ApiError("bad_request");
      const ip = clientKey(req);
      // Checked again: parallel requests may have passed the guard while their bodies arrived.
      if (failures.isBlocked(ip)) throw new ApiError("too_many_attempts");
      if (!safeEqual(attempt, password)) {
        failures.hit(ip);
        await new Promise((resolve) => setTimeout(resolve, loginDelayMs));
        throw new ApiError("bad_password");
      }
      failures.reset(ip);
      const expires = String(Math.floor(Date.now() / 1000) + MAX_AGE);
      setCookie(req, res, `${expires}.${sign(expires)}`, MAX_AGE);
      res.json({ ok: true });
    },

    logout(req, res) {
      setCookie(req, res, "", 0);
      res.json({ ok: true });
    },
  };
}

function readCookie(req, name) {
  const pair = (req.headers.cookie || "").split(/;\s*/).find((part) => part.startsWith(`${name}=`));
  return pair ? pair.slice(name.length + 1) : "";
}

// Hashing first gives equal lengths, as timingSafeEqual requires.
function safeEqual(a, b) {
  const digest = (value) => crypto.createHash("sha256").update(value).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}
