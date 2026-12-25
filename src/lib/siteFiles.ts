import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

// Kept alongside other runtime data, outside public/, uploads and the release tree.
export const siteDirectory = () => path.resolve(process.cwd(), "data", "site");
type Setting = "colors" | "content";

export function readSetting<T>(key: Setting, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(siteDirectory(), key + ".json"), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

// The production server runs one Next process. Keep read, revision check
// and replace synchronous so another request cannot interleave with a save.
export function writeSetting(key: Setting, value: unknown) {
  fs.mkdirSync(siteDirectory(), { recursive: true });
  const destination = path.join(siteDirectory(), key + ".json");
  const temporary = destination + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(temporary, JSON.stringify(value, null, 2), { flag: "wx" });
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}
