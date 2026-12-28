/**
 * Fixed-window counter in memory. Best effort: every serverless instance has its own.
 * All windows last the same, so the Map (insertion order) is also sorted by expiry.
 */
export class RateLimiter {
  #hits = new Map(); // key -> { count, resetAt }

  constructor({ max, windowMs, maxKeys = 5000 }) {
    Object.assign(this, { max, windowMs, maxKeys });
  }

  get size() {
    return this.#hits.size;
  }

  isBlocked(key) {
    this.#dropExpired();
    return (this.#hits.get(key)?.count ?? 0) >= this.max;
  }

  /** Seconds until the key can try again. */
  retryAfter(key) {
    const entry = this.#hits.get(key);
    return String(entry ? Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000)) : 0);
  }

  hit(key) {
    this.#dropExpired();
    const entry = this.#hits.get(key);
    if (entry) {
      entry.count++;
      return;
    }
    if (this.#hits.size >= this.maxKeys) this.#hits.delete(this.#hits.keys().next().value);
    this.#hits.set(key, { count: 1, resetAt: Date.now() + this.windowMs });
  }

  reset(key) {
    this.#hits.delete(key);
  }

  #dropExpired() {
    const now = Date.now();
    for (const [key, { resetAt }] of this.#hits) {
      if (resetAt > now) break;
      this.#hits.delete(key);
    }
  }
}

/** False if the request came through a tunnel or proxy, even when the server only listens on this computer. */
export function isLocalRequest(req) {
  const forwarded = ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-real-ip"].some((name) => req.headers[name] !== undefined);
  return !forwarded && /^(localhost|127(\.\d+){3}|\[::1\])(:\d+)?$/i.test(req.headers.host ?? "");
}

/** The client's IP. IPv6 is cut to its /64, because one user owns the whole block. */
export function clientKey(req) {
  const ip = (req.ip || "unknown").replace(/^::ffff:(?=\d+\.)/, "");
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::").map((part) => part.split(":").filter(Boolean));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  return groups.slice(0, 4).join(":");
}
