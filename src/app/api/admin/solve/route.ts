import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mutateStore, readStore, type SolveRunRecord } from "@/lib/store";
import { AUDIT_ACTOR, guardMutation } from "@/lib/security/guard";
import { solveSeating } from "@/lib/solver/seating";
import { buildInvigilatorRoster } from "@/lib/solver/roster";
import { safeRoute } from "@/lib/http/safe-route";

const solveBodySchema = z
  .object({
    invigilatorsPerRoom: z.coerce.number().int().min(1).max(3).default(1)
  })
  .optional();

async function handlePOST(req: NextRequest) {
  const blocked = guardMutation(req, "solve");
  if (blocked) return blocked;

  let rawBody: unknown = {};
  try {
    const text = await req.text();
    rawBody = text ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedBody = solveBodySchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid solver options." }, { status: 400 });
  }

  const invigilatorsPerRoom = parsedBody.data?.invigilatorsPerRoom ?? 1;
  const store = await readStore();
  const studentRows = store.students;
  const roomRows = store.rooms;
  const teacherRows = store.teachers;

  const logRun = (run: Omit<SolveRunRecord, "id" | "createdAt">, action: string, details: string) =>
    mutateStore((draft, nextId) => {
      const now = new Date().toISOString();
      draft.solveRuns.push({ id: nextId(), createdAt: now, ...run });
      draft.auditLogs.push({ id: nextId(), actor: AUDIT_ACTOR, action, details, createdAt: now });
    });

  const seatingResult = solveSeating(studentRows, roomRows);
  if (!seatingResult.ok) {
    await logRun(
      {
        status: "INFEASIBLE",
        totalStudents: studentRows.length,
        totalRoomsUsed: 0,
        fairnessScore: 0,
        maxMinDiff: 0,
        durationMs: seatingResult.durationMs,
        conflictReportJson: JSON.stringify(seatingResult.conflicts)
      },
      "SOLVE_INFEASIBLE",
      `Seating solver flagged ${seatingResult.conflicts.length} conflict(s).`
    );
    return NextResponse.json({ ok: false, conflicts: seatingResult.conflicts }, { status: 422 });
  }

  const rosterResult = buildInvigilatorRoster(
    seatingResult.assignments,
    teacherRows,
    invigilatorsPerRoom
  );

  if (!rosterResult.ok) {
    await logRun(
      {
        status: "INFEASIBLE",
        totalStudents: studentRows.length,
        totalRoomsUsed: seatingResult.roomsUsedCount,
        fairnessScore: 0,
        maxMinDiff: 0,
        durationMs: seatingResult.durationMs,
        conflictReportJson: JSON.stringify(rosterResult.conflicts)
      },
      "ROSTER_INFEASIBLE",
      `Roster builder flagged ${rosterResult.conflicts.length} conflict(s).`
    );
    return NextResponse.json({ ok: false, conflicts: rosterResult.conflicts }, { status: 422 });
  }

  await mutateStore((draft, nextId) => {
    const now = new Date().toISOString();
    draft.seatAssignments = seatingResult.assignments.map((a) => ({ id: nextId(), ...a }));
    draft.invigilationDuties = rosterResult.duties.map((d) => ({ id: nextId(), ...d }));
    draft.solveRuns.push({
      id: nextId(),
      status: "SUCCESS",
      totalStudents: studentRows.length,
      totalRoomsUsed: seatingResult.roomsUsedCount,
      fairnessScore: rosterResult.fairnessScore,
      maxMinDiff: rosterResult.maxMinDiff,
      durationMs: seatingResult.durationMs,
      conflictReportJson: null,
      createdAt: now
    });
    draft.auditLogs.push({
      id: nextId(),
      actor: AUDIT_ACTOR,
      action: "SOLVE_REGENERATE",
      details: `Seated ${seatingResult.assignments.length} students across ${seatingResult.roomsUsedCount} rooms in ${seatingResult.durationMs}ms; fairness score ${rosterResult.fairnessScore}/100.`,
      createdAt: now
    });
  });

  return NextResponse.json({
    ok: true,
    summary: {
      totalStudents: studentRows.length,
      assignmentsCreated: seatingResult.assignments.length,
      roomsUsed: seatingResult.roomsUsedCount,
      dutiesCreated: rosterResult.duties.length,
      fairnessScore: rosterResult.fairnessScore,
      maxMinDiff: rosterResult.maxMinDiff,
      durationMs: seatingResult.durationMs
    },
    checks: {
      ...seatingResult.checks,
      zeroTeacherDoubleBookings: rosterResult.zeroDoubleBookings
    }
  });
}

export const POST = safeRoute(handlePOST);
