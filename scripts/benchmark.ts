import { solveSeating } from "../src/lib/solver/seating";
import { buildInvigilatorRoster } from "../src/lib/solver/roster";
import type { SolverRoom, SolverStudent, SolverTeacher } from "../src/lib/solver/types";

function runScaleBenchmark(studentCount: number) {
  const roomsNeeded = Math.ceil((studentCount * 1.15) / 150);
  const rooms: SolverRoom[] = Array.from({ length: roomsNeeded }, (_, i) => ({
    id: i + 1,
    roomCode: `HALL-${String(i + 1).padStart(2, "0")}`,
    building: "Exam Complex",
    rows: 10,
    cols: 15,
    capacity: 150
  }));

  const subjects = ["CS101", "EC102", "ME103", "CE104", "MA105", "PH106", "CH107", "EE108"];
  const students: SolverStudent[] = Array.from({ length: studentCount }, (_, i) => ({
    id: i + 1,
    rollNumber: `R26-${String(i + 1).padStart(5, "0")}`,
    name: `Student ${i + 1}`,
    department: "ENG",
    subjectCode: subjects[i % subjects.length]!,
    examDate: "2026-12-20",
    examSlot: "09:30-12:30"
  }));

  const teachers: SolverTeacher[] = Array.from({ length: roomsNeeded + 10 }, (_, i) => ({
    id: i + 1,
    employeeId: `FAC-${String(i + 1).padStart(3, "0")}`,
    name: `Faculty ${i + 1}`,
    department: "ENG",
    availableSlots: "ALL",
    maxDuties: 5
  }));

  const t0 = performance.now();
  const seating = solveSeating(students, rooms);
  const t1 = performance.now();

  if (!seating.ok) {
    throw new Error(
      `Benchmark infeasible at ${studentCount} students: ${seating.conflicts[0]?.issue}`
    );
  }

  const roster = buildInvigilatorRoster(seating.assignments, teachers, 1);
  const t2 = performance.now();

  if (!roster.ok) {
    throw new Error(`Roster failed at ${studentCount} students`);
  }

  return {
    students: studentCount,
    rooms: roomsNeeded,
    seatingMs: Number((t1 - t0).toFixed(2)),
    rosterMs: Number((t2 - t1).toFixed(2)),
    totalMs: Number((t2 - t0).toFixed(2)),
    checksPassed:
      seating.checks.allStudentsSeatedOnce &&
      seating.checks.capacityRespected &&
      seating.checks.zeroAdjacentSameSubject &&
      roster.zeroDoubleBookings,
    fairnessScore: roster.fairnessScore
  };
}

console.log("Running SeatSmart Solver & Roster Benchmarks...\n");
for (const size of [1000, 5000, 10000]) {
  const result = runScaleBenchmark(size);
  console.log(
    `${result.students} students (${result.rooms} rooms): seating=${result.seatingMs}ms, roster=${result.rosterMs}ms, total=${result.totalMs}ms, valid=${result.checksPassed}, fairness=${result.fairnessScore}/100`
  );
}
