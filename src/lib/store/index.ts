import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { StoreData } from "./types";

export * from "./types";

export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
  }
}

export function emptyStore(): StoreData {
  return {
    version: 1,
    nextId: 1,
    students: [],
    rooms: [],
    teachers: [],
    seatAssignments: [],
    invigilationDuties: [],
    solveRuns: [],
    auditLogs: [],
    attendance: []
  };
}

/**
 * Where the JSON file lives.
 * - DATA_FILE env var wins (absolute or relative to the project root).
 * - On Vercel/AWS Lambda the project folder is read-only, so we fall back to the OS temp dir
 *   (data there is temporary and may reset on cold starts).
 * - Otherwise: ./data/seatsmart.json
 */
export function getDataFilePath(env: NodeJS.ProcessEnv = process.env): string {
  const custom = env.DATA_FILE?.trim();
  if (custom) return path.resolve(process.cwd(), custom);
  if (env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME) return path.join(os.tmpdir(), "seatsmart.json");
  return path.resolve(process.cwd(), "data", "seatsmart.json");
}

export function isEphemeralStorage(env: NodeJS.ProcessEnv = process.env): boolean {
  return !env.DATA_FILE?.trim() && Boolean(env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME);
}

let cache: { file: string; data: StoreData } | null = null;
// Serialises writers inside this process so two requests cannot overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

export function normalise(raw: unknown): StoreData {
  const base = emptyStore();
  if (typeof raw !== "object" || raw === null) return base;
  const r = raw as Partial<StoreData>;
  return {
    version: 1,
    nextId: typeof r.nextId === "number" && r.nextId > 0 ? r.nextId : 1,
    students: Array.isArray(r.students) ? r.students : [],
    rooms: Array.isArray(r.rooms) ? r.rooms : [],
    teachers: Array.isArray(r.teachers) ? r.teachers : [],
    seatAssignments: Array.isArray(r.seatAssignments) ? r.seatAssignments : [],
    invigilationDuties: Array.isArray(r.invigilationDuties) ? r.invigilationDuties : [],
    solveRuns: Array.isArray(r.solveRuns) ? r.solveRuns : [],
    auditLogs: Array.isArray(r.auditLogs) ? r.auditLogs : [],
    attendance: Array.isArray(r.attendance) ? r.attendance : []
  };
}

async function load(): Promise<StoreData> {
  const file = getDataFilePath();
  if (cache && cache.file === file) return cache.data;
  let data: StoreData;
  try {
    const text = await fs.readFile(file, "utf8");
    data = normalise(JSON.parse(text));
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      data = emptyStore();
    } else {
      throw new StorageError("Could not read the data file. It may be corrupted.", { cause: err });
    }
  }
  cache = { file, data };
  return data;
}

async function persist(data: StoreData): Promise<void> {
  const file = getDataFilePath();
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(tmp, JSON.stringify(data), "utf8");
    await fs.rename(tmp, file); // atomic replace: a crash never leaves a half-written file
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw new StorageError("Could not write the data file. Is the folder writable?", {
      cause: err
    });
  }
}

/** Read-only snapshot. Treat the result as immutable. */
export async function readStore(): Promise<StoreData> {
  await queue.catch(() => undefined); // wait for any in-flight write
  return load();
}

/**
 * Runs `fn` against a private copy of the data and saves it atomically only if `fn` succeeds.
 * If `fn` throws, nothing is written (same guarantee as a database transaction).
 */
export function mutateStore<T>(fn: (draft: StoreData, nextId: () => number) => T): Promise<T> {
  const run = async (): Promise<T> => {
    const current = await load();
    const draft = structuredClone(current);
    const nextId = () => draft.nextId++;
    const result = fn(draft, nextId);
    await persist(draft);
    cache = { file: getDataFilePath(), data: draft };
    return result;
  };
  const task = queue.then(run, run);
  queue = task.catch(() => undefined);
  return task;
}

/** Test helper: forget the in-memory copy so the next read hits the file again. */
export function resetStoreCache(): void {
  cache = null;
  queue = Promise.resolve();
}
