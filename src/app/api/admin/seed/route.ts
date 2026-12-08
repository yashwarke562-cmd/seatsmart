import { NextRequest, NextResponse } from "next/server";
import { AUDIT_ACTOR, guardMutation } from "@/lib/security/guard";
import { runDemoSeed } from "@/lib/store/seed";
import { safeRoute } from "@/lib/http/safe-route";

async function handlePOST(req: NextRequest) {
  const blocked = guardMutation(req, "seed");
  if (blocked) return blocked;

  const summary = await runDemoSeed(AUDIT_ACTOR);
  return NextResponse.json({ ok: true, summary });
}

export const POST = safeRoute(handlePOST);
