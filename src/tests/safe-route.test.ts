import { describe, expect, it, vi } from "vitest";
import { StorageError } from "@/lib/store";
import { classifyStorageError, safeRoute } from "@/lib/http/safe-route";

describe("classifyStorageError", () => {
  it("recognises storage failures", () => {
    expect(classifyStorageError(new StorageError("disk full"))).toBe("storage");
  });

  it("treats everything else as unknown", () => {
    expect(classifyStorageError(new Error("boom"))).toBe("unknown");
    expect(classifyStorageError("string")).toBe("unknown");
  });
});

describe("safeRoute", () => {
  it("passes successful responses through", async () => {
    const handler = safeRoute(async () => Response.json({ ok: true }));
    expect((await handler()).status).toBe(200);
  });

  it("returns 503 with guidance when the data file cannot be used", async () => {
    const handler = safeRoute(async () => {
      throw new StorageError("cannot write");
    });
    const res = await handler();
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe("storage");
    expect(body.error).toContain("DATA_FILE");
  });

  it("returns a generic 500 and logs no message text for unexpected errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const handler = safeRoute(async () => {
      throw new Error("roll CS2026-001 Aarav Sharma leaked");
    });
    const res = await handler();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("Aarav");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("Aarav");
    spy.mockRestore();
  });
});
