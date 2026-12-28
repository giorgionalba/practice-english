import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createAuth } from "./auth.js";
import { createChatHandler } from "./chat.js";
import { ApiError } from "./errors.js";
import { describeClis } from "./cli.js";
import { describeProviders } from "./providers.js";
import { RateLimiter, clientKey, isLocalRequest } from "./rate-limit.js";

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

// Vercel serves public/ from its CDN without running this code, so vercel.json
// repeats these headers. A test checks that both stay equal.
export const SECURITY_HEADERS = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "microphone=(self), camera=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

// File names are not hashed: browsers must revalidate (cheap, thanks to ETag).
export const CACHE = {
  default: "public, max-age=0, must-revalidate",
  fonts: "public, max-age=31536000, immutable",
};

export function setupApp(app, config) {
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use((req, res, next) => {
    res.set(SECURITY_HEADERS);
    next();
  });

  app.use("/api", createApi(config));

  app.use(express.static(PUBLIC_DIR, {
    cacheControl: false,
    setHeaders(res, file) {
      const isFont = path.relative(PUBLIC_DIR, file).startsWith(`fonts${path.sep}`);
      res.set("Cache-Control", isFont ? CACHE.fonts : CACHE.default);
    },
  }));
  app.use((req, res) => res.status(404).type("txt").send("Not found"));
  app.use(handleError);
  return app;
}

function createApi(config) {
  const api = express.Router();
  const auth = createAuth(config);
  const chatLimiter = new RateLimiter({ max: config.chatPerMinute, windowMs: 60_000 });

  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", (req, res) => res.json({ ok: true }));
  api.get("/me", auth.require, (req, res) => res.json({ ok: true }));
  let asked = null; // looking for CLIs starts processes, so several requests share one look
  api.get("/llm", auth.require, async (req, res) => {
    let clis = [];
    if (config.local && isLocalRequest(req)) {
      if (!asked || Date.now() - asked.at > 3000) asked = { at: Date.now(), clis: describeClis(config) };
      clis = await asked.clis;
    }
    res.json({ ...describeProviders(config), clis });
  });
  api.post("/login", auth.guardLogin, express.json({ limit: "4kb" }), auth.login);
  api.post("/logout", auth.logout);
  api.post(
    "/chat",
    // Cheap checks first: nobody can make us read a big body without a session.
    auth.require,
    (req, res, next) => {
      const key = clientKey(req);
      if (chatLimiter.isBlocked(key)) {
        res.set("Retry-After", chatLimiter.retryAfter(key));
        throw new ApiError("rate_limited");
      }
      chatLimiter.hit(key);
      next();
    },
    // 3 MB of files is 4 MB in base64, plus the messages. Vercel rejects bodies over 4.5 MB.
    express.json({ limit: "4.5mb" }),
    createChatHandler(config),
  );
  api.use((req, res) => res.status(404).json({ error: "not_found" }));
  return api;
}

function handleError(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (!(err instanceof ApiError)) {
    // Errors from body-parser and friends carry an HTTP status.
    if (err.status === 413) err = new ApiError("too_large");
    else if (err.status >= 400 && err.status < 500) err = new ApiError("bad_request");
    else {
      console.error("Unexpected error:", err);
      return res.status(500).json({ error: "upstream" });
    }
  }
  res.status(err.status).json({ error: err.code });
}
