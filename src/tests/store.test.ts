import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDataFilePath, mutateStore, readStore, resetStoreCache } from "@/lib/store";
import { runDemoSeed } from "@/lib/store/seed";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "seatsmart-test-"));
  process.env.DATA_FILE = path.join(dir, "data.json");
  resetStoreCache();
});

afterEach(() => {
  delete process.env.DATA_FILE;
  resetStoreCache();
  rmSync(dir, { recursive: true, force: true });
});

describe("JSON file store", () => {
  it("starts empty when no file exists and does not create one on read", async () => {
    const store = await readStore();
    expect(store.students).toHaveLength(0);
    expect(existsSync(getDataFilePath())).toBe(false);
  });

  it("persists changes to disk and survives a cache reset (simulated restart)", async () => {
    await mutateStore((draft, nextId) => {
      draft.rooms.push({
        id: nextId(),
        roomCode: "R1",
        building: "B",
        rows: 2,
        cols: 2,
        capacity: 4
      });
    });
    expect(JSON.parse(readFileSync(getDataFilePath(), "utf8")).rooms).toHaveLength(1);
    resetStoreCache();
    expect((await readStore()).rooms[0]?.roomCode).toBe("R1");
  });

  it("writes nothing when the mutation throws (transaction-like rollback)", async () => {
    await expect(
      mutateStore((draft) => {
        draft.rooms.push({ id: 1, roomCode: "X", building: "B", rows: 1, cols: 1, capacity: 1 });
        throw new Error("fail");
      })
    ).rejects.toThrow("fail");
    expect((await readStore()).rooms).toHaveLength(0);
  });

  it("hands out unique ids even for concurrent writers", async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        mutateStore((draft, nextId) => {
          draft.auditLogs.push({
            id: nextId(),
            actor: "t",
            action: "A",
            details: String(i),
            createdAt: ""
          });
        })
      )
    );
    const logs = (await readStore()).auditLogs;
    expect(logs).toHaveLength(20);
    expect(new Set(logs.map((l) => l.id)).size).toBe(20);
  });

  it("seeds the demo campus with a valid solved plan", async () => {
    const summary = await runDemoSeed();
    expect(summary.studentsSeeded).toBe(200);
    expect(summary.assignmentsCreated).toBe(200);
    const store = await readStore();
    expect(store.seatAssignments).toHaveLength(200);
    expect(store.invigilationDuties.length).toBeGreaterThan(0);
  });
});
