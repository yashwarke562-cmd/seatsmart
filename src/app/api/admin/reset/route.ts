import { NextRequest, NextResponse } from "next/server";
import { AUDIT_ACTOR, guardMutation } from "@/lib/security/guard";
import { emptyStore, mutateStore } from "@/lib/store";
import { safeRoute } from "@/lib/http/safe-route";

/** Clears every student, room, teacher, seating plan, duty and attendance record. */
async function handlePOST(req: NextRequest) {
  const blocked = guardMutation(req, "reset");
  if (blocked) return blocked;

  await mutateStore((draft, nextId) => {
    Object.assign(draft, emptyStore(), { nextId: draft.nextId });
    draft.auditLogs.push({
      id: nextId(),
      actor: AUDIT_ACTOR,
      action: "DATA_RESET",
      details: "All data cleared by admin",
      createdAt: new Date().toISOString()
    });
  });
  return NextResponse.json({ ok: true });
}

export const POST = safeRoute(handlePOST);
