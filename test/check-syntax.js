// Parses every JavaScript file of the project without running it (npm run check).
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = ["bin", "lib", "public", "test"].flatMap((dir) =>
  readdirSync(path.join(root, dir), { recursive: true })
    .filter((file) => /\.m?js$/.test(file))
    .map((file) => path.join(dir, file)),
);

let failed = 0;
for (const file of ["server.js", ...files]) {
  try {
    execFileSync(process.execPath, ["--check", path.join(root, file)], { stdio: "inherit" });
  } catch {
    failed++;
  }
}
console.log(`${files.length + 1} files checked, ${failed} with errors`);
process.exitCode = failed ? 1 : 0;
