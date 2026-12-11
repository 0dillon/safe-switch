import fs from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), ".data");

export function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(DIR, name), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}

/** Write-then-rename so a crash can't leave a half-written file. */
export function writeJson(name: string, value: unknown) {
  fs.mkdirSync(DIR, { recursive: true });
  const target = path.join(DIR, name);
  fs.writeFileSync(`${target}.tmp`, JSON.stringify(value));
  fs.renameSync(`${target}.tmp`, target);
}
