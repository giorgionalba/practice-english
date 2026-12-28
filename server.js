import dotenv from "dotenv";
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express"; // Vercel looks for this import to detect the entry file
import { setupApp } from "./lib/app.js";
import { loadConfig } from "./lib/config.js";
import { fillLocalSecrets } from "./lib/local.js";

// The app's own .env, not one of the folder where `npx` runs.
const root = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(root, ".env"), quiet: true });

// Vercel and the tests import the app; we only listen when run as `node server.js` or with `npx`.
const started = process.argv[1] ? realpathSync(process.argv[1]) : "";
const runDirectly = !process.env.VERCEL && ["server.js", path.join("bin", "practice-english.js")].some((file) => started === path.join(root, file));

let config = loadConfig(process.env);
if (runDirectly) config = fillLocalSecrets(config);
const app = setupApp(express(), config);

if (runDirectly) {
  const server = app.listen(config.port, config.host, (err) => {
    if (err) {
      console.error(`Could not listen on ${config.host}, port ${config.port}: ${err.message}`);
      process.exit(1);
    }
    console.log(`Practice English running on http://localhost:${server.address().port}`);
    if (config.passwordIsGenerated) console.log(`Password: ${config.password}`);
    if (!config.local) console.log("Shared mode: subscriptions (Claude, ChatGPT...) only work when the app is open just to this computer");
    if (!config.password) console.warn("Warning: APP_PASSWORD is not set, login is blocked until you set it");
    else if (!config.sessionSecret && !config.apiKey) console.warn("Warning: SESSION_SECRET is not set, login is blocked until you set it (see .env.example)");
  });

  // Needed in containers: as PID 1, node ignores SIGTERM unless it is handled.
  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

export default app;
