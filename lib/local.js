import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

// Outside the project, so it cannot be committed and it survives updates.
const FILE = path.join(homedir(), ".practice-english", "local.json");

/**
 * On someone's own computer, creates the password and the session secret that are not set, and keeps them.
 * Deployments get nothing: there, a missing secret has to keep the app closed.
 */
export function fillLocalSecrets(config, file = FILE) {
  if (!config.local || (config.password && config.sessionSecret)) return config;
  let saved = {};
  try {
    saved = JSON.parse(readFileSync(file, "utf8")) ?? {};
  } catch { /* first run, or a broken file: start again */ }
  const keep = (value, bytes) => (typeof value === "string" && value.length >= 12 ? value : randomBytes(bytes).toString("base64url"));
  const next = { password: keep(saved.password, 12), sessionSecret: keep(saved.sessionSecret, 32) };
  if (next.password !== saved.password || next.sessionSecret !== saved.sessionSecret) {
    try {
      mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
    } catch (err) {
      console.warn(`Could not save ${file} (${err.code}): the password will change on the next start`);
    }
  }
  return { ...config, password: config.password || next.password, passwordIsGenerated: !config.password, sessionSecret: config.sessionSecret || next.sessionSecret };
}
