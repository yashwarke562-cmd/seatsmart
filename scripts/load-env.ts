import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Minimal .env loader for CLI scripts (seed, doctor). Next.js loads .env itself
 * for `npm run dev`; plain tsx scripts do not. Existing process.env values are never overwritten.
 */
export function loadEnvFile(file = ".env"): boolean {
  const full = path.resolve(process.cwd(), file);
  if (!existsSync(full)) return false;
  for (const rawLine of readFileSync(full, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return true;
}

loadEnvFile();
