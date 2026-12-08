import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { byKeys } from "@/lib/store/sort";
import { guardRead } from "@/lib/security/guard";
import { GENERIC_LOOKUP_ERROR, lookupQuerySchema, namesMatch } from "@/lib/lookup/service";
import { safeRoute } from "@/lib/http/safe-route";

async function handleGET(req: NextRequest) {
  // Public endpoint: strict per-IP limit slows down roll-number guessing.
  const blocked = guardRead(req, "lookup", 20);
  if (blocked) return blocked;

  const url = new URL(req.url);
  const parsed = lookupQuerySchema.safeParse({
    rollNumber: url.searchParams.get("rollNumber") ?? "",
    name: url.searchParams.get("name") ?? ""
  });

  if (!parsed.success) {
    return NextResponse.json({ error: GENERIC_LOOKUP_ERROR }, { status: 400 });
  }

  const requestedRoll = parsed.data.rollNumber.toUpperCase();
  const store = await readStore();
  const rows = store.seatAssignments
    .filter((a) => a.rollNumber.toUpperCase() === requestedRoll)
    .sort(
      byKeys(
        (a) => a.examDate,
        (a) => a.examSlot
      )
    )
    // Return only the fields a student needs (no internal ids).
    .map((a) => ({
      rollNumber: a.rollNumber,
      studentName: a.studentName,
      department: a.department,
      subjectCode: a.subjectCode,
      examDate: a.examDate,
      examSlot: a.examSlot,
      roomCode: a.roomCode,
      building: a.building,
      seatLabel: a.seatLabel,
      rowIndex: a.rowIndex,
      colIndex: a.colIndex,
      reason: a.reason
    }));

  // Same generic 404 for "no such roll" and "wrong name" so nobody can probe which rolls exist.
  const matching = rows.filter((r) => namesMatch(r.studentName, parsed.data.name));
  if (matching.length === 0) {
    return NextResponse.json({ error: GENERIC_LOOKUP_ERROR }, { status: 404 });
  }

  return NextResponse.json({ assignments: matching });
}

export const GET = safeRoute(handleGET);
