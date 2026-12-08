import { mutateStore } from "./index";
import { generateDemoCampusData } from "./seed-data";
import { solveSeating } from "@/lib/solver/seating";
import { buildInvigilatorRoster } from "@/lib/solver/roster";

export interface SeedSummary {
  studentsSeeded: number;
  roomsSeeded: number;
  teachersSeeded: number;
  assignmentsCreated: number;
  dutiesCreated: number;
  fairnessScore: number;
}

/** Replaces all data with the deterministic demo campus and a freshly solved plan. */
export async function runDemoSeed(actor = "Exam Cell"): Promise<SeedSummary> {
  const demo = generateDemoCampusData();

  return mutateStore((draft, nextId) => {
    const now = new Date().toISOString();
    const rooms = demo.rooms.map((r) => ({ id: nextId(), ...r }));
    const teachers = demo.teachers.map((t) => ({ id: nextId(), ...t }));
    const students = demo.students.map((s) => ({ id: nextId(), createdAt: now, ...s }));

    const solveResult = solveSeating(students, rooms);
    if (!solveResult.ok) {
      throw new Error(`Demo seed seating failed: ${solveResult.conflicts[0]?.issue ?? "unknown"}`);
    }
    const rosterResult = buildInvigilatorRoster(solveResult.assignments, teachers);
    if (!rosterResult.ok) {
      throw new Error(`Demo seed roster failed: ${rosterResult.conflicts[0]?.issue ?? "unknown"}`);
    }

    draft.rooms = rooms;
    draft.teachers = teachers;
    draft.students = students;
    draft.seatAssignments = solveResult.assignments.map((a) => ({ id: nextId(), ...a }));
    draft.invigilationDuties = rosterResult.duties.map((d) => ({ id: nextId(), ...d }));
    draft.solveRuns = [
      {
        id: nextId(),
        status: "SUCCESS",
        totalStudents: students.length,
        totalRoomsUsed: solveResult.roomsUsedCount,
        fairnessScore: rosterResult.fairnessScore,
        maxMinDiff: rosterResult.maxMinDiff,
        durationMs: solveResult.durationMs,
        conflictReportJson: null,
        createdAt: now
      }
    ];
    draft.auditLogs.push({
      id: nextId(),
      actor,
      action: "SEED_DEMO_DATA",
      details: `Loaded ${students.length} students, ${rooms.length} rooms, ${teachers.length} teachers and generated seating/roster.`,
      createdAt: now
    });

    return {
      studentsSeeded: students.length,
      roomsSeeded: rooms.length,
      teachersSeeded: teachers.length,
      assignmentsCreated: solveResult.assignments.length,
      dutiesCreated: rosterResult.duties.length,
      fairnessScore: rosterResult.fairnessScore
    };
  });
}
