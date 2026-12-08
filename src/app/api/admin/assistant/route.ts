import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { guardRead } from "@/lib/security/guard";
import { answerQuestion, computeAnalytics } from "@/lib/analytics/summary";
import { safeRoute } from "@/lib/http/safe-route";

async function handleGET(req: NextRequest) {
  const blocked = guardRead(req, "assistant");
  if (blocked) return blocked;
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 200) ?? "";
  const store = await readStore();
  if (!q) return NextResponse.json({ analytics: computeAnalytics(store) });
  return NextResponse.json({ answer: answerQuestion(store, q) });
}

export const GET = safeRoute(handleGET);
