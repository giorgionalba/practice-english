import "dotenv/config";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express"; // Vercel looks for this import to detect the entry file
import { setupApp } from "./lib/app.js";
import { loadConfig } from "./lib/config.js";

const config = loadConfig(process.env);
const app = setupApp(express(), config);

// Vercel and the tests import the app; we only listen when run as `node server.js`.
const runDirectly = Boolean(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (runDirectly && !process.env.VERCEL) {
  const server = app.listen(config.port, (err) => {
    if (err) {
      console.error(`Could not listen on port ${config.port}: ${err.message}`);
      process.exit(1);
    }
    console.log(`Practice English running on http://localhost:${server.address().port}`);
    if (!config.apiKey) console.log("OPENROUTER_API_KEY is not set: each person chooses an AI provider in Settings (see the README)");
    if (!config.password) console.warn("Warning: APP_PASSWORD is not set, login is blocked until you set it");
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
