import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { checkRateLimit, resetRateLimiter } from "@/lib/security/rate-limit";
import { guardMutation, guardRead, isReadOnlyMode } from "@/lib/security/guard";
import { lookupQuerySchema, namesMatch, normalizeName } from "@/lib/lookup/service";

const mockReadStore = vi.fn();
vi.mock("@/lib/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/store")>();
  return { ...actual, readStore: () => mockReadStore() };
});

function makeReq(url: string, ip = "1.2.3.4"): NextRequest {
  return new NextRequest(url, { headers: { "x-forwarded-for": ip } });
}

function mockSeatRows(rows: Array<Record<string, unknown>>) {
  mockReadStore.mockResolvedValue({ seatAssignments: rows });
}

const aarav = {
  rollNumber: "CS2026-001",
  studentName: "Aarav Sharma",
  department: "CSE",
  subjectCode: "CS101",
  examDate: "2026-12-15",
  examSlot: "09:30-12:30",
  roomCode: "A-101",
  building: "Block A",
  seatLabel: "R1C1",
  rowIndex: 0,
  colIndex: 0,
  reason: "test"
};

describe("rate limiter", () => {
  beforeEach(() => resetRateLimiter());

  it("blocks after the limit and reports a retry delay", () => {
    for (let i = 0; i < 3; i++) expect(checkRateLimit("k", 3, 60_000, 1000).allowed).toBe(true);
    const blocked = checkRateLimit("k", 3, 60_000, 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("allows again after the window expires", () => {
    checkRateLimit("k", 1, 1000, 0);
    expect(checkRateLimit("k", 1, 1000, 0).allowed).toBe(false);
    expect(checkRateLimit("k", 1, 1000, 1001).allowed).toBe(true);
  });
});

describe("request guards", () => {
  beforeEach(() => {
    resetRateLimiter();
    delete process.env.READ_ONLY_MODE;
  });

  it("detects READ_ONLY_MODE only for the value true", () => {
    expect(isReadOnlyMode({ READ_ONLY_MODE: "true" } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(isReadOnlyMode({ READ_ONLY_MODE: " TRUE " } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(isReadOnlyMode({ READ_ONLY_MODE: "false" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isReadOnlyMode({} as unknown as NodeJS.ProcessEnv)).toBe(false);
  });

  it("refuses data-changing requests with 403 in read-only mode", async () => {
    process.env.READ_ONLY_MODE = "true";
    const res = guardMutation(makeReq("http://x/api/admin/solve"), "solve");
    expect(res?.status).toBe(403);
  });

  it("rate limits mutations per IP but not across IPs", () => {
    for (let i = 0; i < 20; i++) {
      expect(guardMutation(makeReq("http://x/a", "9.9.9.9"), "solve")).toBeNull();
    }
    expect(guardMutation(makeReq("http://x/a", "9.9.9.9"), "solve")?.status).toBe(429);
    expect(guardMutation(makeReq("http://x/a", "8.8.8.8"), "solve")).toBeNull();
  });

  it("still allows reads in read-only mode", () => {
    process.env.READ_ONLY_MODE = "true";
    expect(guardRead(makeReq("http://x/api/admin/dashboard"), "dashboard")).toBeNull();
  });
});

describe("lookup service", () => {
  it("normalizes names for forgiving but exact matching", () => {
    expect(normalizeName("  Aarav   SHARMA ")).toBe("aarav sharma");
    expect(namesMatch("Aarav Sharma", "aarav sharma")).toBe(true);
    expect(namesMatch("José Núñez", "jose nunez")).toBe(true);
    expect(namesMatch("Aarav Sharma", "Aarav")).toBe(false);
    expect(namesMatch("Aarav Sharma", "   ")).toBe(false);
  });

  it("validates roll number format and requires a name", () => {
    expect(lookupQuerySchema.safeParse({ rollNumber: "CS2026-001", name: "Aarav" }).success).toBe(
      true
    );
    expect(lookupQuerySchema.safeParse({ rollNumber: "bad roll!", name: "Aarav" }).success).toBe(
      false
    );
    expect(lookupQuerySchema.safeParse({ rollNumber: "CS2026-001", name: "" }).success).toBe(false);
  });
});

describe("GET /api/lookup (public, roll number + name)", () => {
  beforeEach(() => {
    resetRateLimiter();
    vi.clearAllMocks();
  });

  it("returns the seat when roll number and name both match", async () => {
    mockSeatRows([aarav]);
    const { GET } = await import("@/app/api/lookup/route");
    const res = await GET(makeReq("http://x/api/lookup?rollNumber=cs2026-001&name=aarav%20sharma"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { assignments: unknown[] };
    expect(body.assignments).toHaveLength(1);
  });

  it("returns the same generic 404 for a wrong name as for an unknown roll", async () => {
    const { GET } = await import("@/app/api/lookup/route");
    mockSeatRows([aarav]);
    const wrongName = await GET(makeReq("http://x/api/lookup?rollNumber=CS2026-001&name=Nobody"));
    mockSeatRows([]);
    const unknownRoll = await GET(makeReq("http://x/api/lookup?rollNumber=ZZ-999&name=Nobody"));
    expect(wrongName.status).toBe(404);
    expect(unknownRoll.status).toBe(404);
    expect(await wrongName.json()).toEqual(await unknownRoll.json());
  });

  it("rejects a missing name with 400 and never touches the data store", async () => {
    const { GET } = await import("@/app/api/lookup/route");
    const res = await GET(makeReq("http://x/api/lookup?rollNumber=CS2026-001"));
    expect(res.status).toBe(400);
    expect(mockReadStore).not.toHaveBeenCalled();
  });

  it("rate limits repeated guessing from one IP", async () => {
    mockSeatRows([]);
    const { GET } = await import("@/app/api/lookup/route");
    let last = 0;
    for (let i = 0; i < 21; i++) {
      last = (await GET(makeReq("http://x/api/lookup?rollNumber=CS2026-001&name=Guess"))).status;
    }
    expect(last).toBe(429);
  });
});
