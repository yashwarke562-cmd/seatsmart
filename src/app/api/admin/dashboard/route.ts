import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { byKeys } from "@/lib/store/sort";
import { guardRead } from "@/lib/security/guard";
import { verifySeatingAssignments } from "@/lib/solver/seating";
import { calculateFairnessScore } from "@/lib/solver/roster";
import { safeRoute } from "@/lib/http/safe-route";

async function handleGET(req: NextRequest) {
  const blocked = guardRead(req, "dashboard");
  if (blocked) return blocked;

  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") ?? "25") || 25)
  );
  const offset = (page - 1) * pageSize;

  const store = await readStore();

  const allRooms = [...store.rooms].sort(byKeys((r) => r.roomCode));
  const allStudents = store.students;
  const allTeachers = [...store.teachers].sort(byKeys((t) => t.employeeId));
  const allAssignments = [...store.seatAssignments].sort(
    byKeys(
      (a) => a.roomCode,
      (a) => a.rowIndex,
      (a) => a.colIndex
    )
  );
  const allDuties = [...store.invigilationDuties].sort(
    byKeys(
      (d) => d.examDate,
      (d) => d.examSlot,
      (d) => d.roomCode
    )
  );
  const pagedAssignments = [...store.seatAssignments]
    .sort(
      byKeys(
        (a) => a.examDate,
        (a) => a.examSlot,
        (a) => a.roomCode,
        (a) => a.rowIndex,
        (a) => a.colIndex
      )
    )
    .slice(offset, offset + pageSize);
  const latestRuns = store.solveRuns.length ? [store.solveRuns[store.solveRuns.length - 1]] : [];
  const recentLogs = [...store.auditLogs].sort((a, b) => b.id - a.id).slice(0, 20);

  const studentCountRow = { count: allStudents.length };
  const roomCountRow = { count: allRooms.length };
  const teacherCountRow = { count: allTeachers.length };
  const assignmentCountRow = { count: allAssignments.length };

  // Room utilization per (examDate, examSlot, room)
  const roomSlotCounts = new Map<string, number>();
  const slotsSet = new Set<string>();
  for (const a of allAssignments) {
    const slotKey = `${a.examDate} (${a.examSlot})`;
    slotsSet.add(slotKey);
    const key = `${a.roomCode}::${slotKey}`;
    roomSlotCounts.set(key, (roomSlotCounts.get(key) ?? 0) + 1);
  }

  const slotCount = Math.max(1, slotsSet.size);
  const roomUtilization = allRooms.map((r) => {
    let totalAssigned = 0;
    for (const [k, v] of roomSlotCounts.entries()) {
      if (k.startsWith(`${r.roomCode}::`)) totalAssigned += v;
    }
    const maxPossible = r.capacity * slotCount;
    const utilizationPct = maxPossible > 0 ? Math.round((totalAssigned / maxPossible) * 100) : 0;
    return {
      ...r,
      totalAssigned,
      maxPossible,
      utilizationPct
    };
  });

  // Duties per teacher & clash checks
  const teacherCounts = new Map<number, number>(allTeachers.map((t) => [t.id, 0]));
  const seenTeacherSlot = new Set<string>();
  let zeroTeacherDoubleBookings = true;
  for (const d of allDuties) {
    teacherCounts.set(d.teacherId, (teacherCounts.get(d.teacherId) ?? 0) + 1);
    const key = `${d.examDate}::${d.examSlot}::${d.teacherId}`;
    if (seenTeacherSlot.has(key)) zeroTeacherDoubleBookings = false;
    seenTeacherSlot.add(key);
  }

  const dutiesPerTeacher = allTeachers.map((t) => ({
    employeeId: t.employeeId,
    name: t.name,
    department: t.department,
    count: teacherCounts.get(t.id) ?? 0
  }));

  const countValues = dutiesPerTeacher.map((d) => d.count);
  const maxMinDiff =
    countValues.length > 0 ? Math.max(...countValues) - Math.min(...countValues) : 0;
  const fairnessScore = calculateFairnessScore(countValues);

  const seatingChecks =
    allAssignments.length > 0
      ? verifySeatingAssignments(allStudents, allRooms, allAssignments)
      : {
          capacityRespected: true,
          zeroAdjacentSameSubject: true,
          allStudentsSeatedOnce: allStudents.length === 0
        };

  const latestRun = latestRuns[0] ?? null;

  return NextResponse.json({
    counts: {
      students: studentCountRow.count,
      rooms: roomCountRow.count,
      teachers: teacherCountRow.count,
      assignments: assignmentCountRow.count,
      duties: allDuties.length
    },
    roomUtilization,
    dutiesPerTeacher,
    duties: allDuties,
    fairnessScore,
    maxMinDiff,
    checks: {
      ...seatingChecks,
      zeroTeacherDoubleBookings
    },
    latestRun: latestRun
      ? {
          ...latestRun,
          conflicts: latestRun.conflictReportJson ? JSON.parse(latestRun.conflictReportJson) : []
        }
      : null,
    assignmentsPage: {
      page,
      pageSize,
      total: assignmentCountRow.count,
      rows: pagedAssignments
    },
    rooms: allRooms,
    allAssignmentsForGrid: allAssignments,
    auditLogs: recentLogs
  });
}

export const GET = safeRoute(handleGET);
