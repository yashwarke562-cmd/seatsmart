import { NextRequest, NextResponse } from "next/server";
import { mutateStore, normalise, readStore } from "@/lib/store";
import { guardMutation, guardRead, AUDIT_ACTOR } from "@/lib/security/guard";
import { verifySeating } from "@/lib/analytics/verify";
import { safeRoute } from "@/lib/http/safe-route";

async function handleGET(req: NextRequest) {
  const blocked = guardRead(req, "backup", 30);
  if (blocked) return blocked;
  const store = await readStore();
  return new NextResponse(JSON.stringify(store, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="seatsmart-backup.json"' }
  });
}

/** Restore: the uploaded seating plan must pass verification, otherwise nothing is saved. */
async function handlePOST(req: NextRequest) {
  const blocked = guardMutation(req, "restore");
  if (blocked) return blocked;
  const raw: unknown = await req.json().catch(() => null);
  if (typeof raw !== "object" || raw === null || (raw as { version?: unknown }).version !== 1) {
    return NextResponse.json({ error: "This is not a valid SeatSmart backup file." }, { status: 400 });
  }
  const incoming = normalise(raw);
  const check = verifySeating(incoming.seatAssignments, incoming.rooms);
  if (!check.ok) {
    return NextResponse.json({ error: "Backup contains an invalid seating plan.", problems: check.problems.slice(0, 10) }, { status: 422 });
  }
  await mutateStore((draft, nextId) => {
    Object.assign(draft, incoming);
    draft.nextId = Math.max(draft.nextId, 1);
    draft.auditLogs.push({ id: nextId(), actor: AUDIT_ACTOR, action: "BACKUP_RESTORED", details: "Data restored from backup file", createdAt: new Date().toISOString() });
  });
  return NextResponse.json({ ok: true });
}

export const GET = safeRoute(handleGET);
export const POST = safeRoute(handlePOST);
