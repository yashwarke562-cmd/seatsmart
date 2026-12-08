import { describe, expect, it } from "vitest";
import { buildInvigilatorRoster, calculateFairnessScore } from "@/lib/solver/roster";
import { solveSeating } from "@/lib/solver/seating";
import type { SolverRoom, SolverStudent, SolverTeacher } from "@/lib/solver/types";
import { generateDemoCampusData } from "@/lib/store/seed-data";

describe("Invigilator Roster", () => {
  it("balances duties with max-min diff <= 1 and zero double-bookings on demo data", () => {
    const demo = generateDemoCampusData();
    const students: SolverStudent[] = demo.students.map((s, idx) => ({ id: idx + 1, ...s }));
    const rooms: SolverRoom[] = demo.rooms.map((r, idx) => ({ id: idx + 1, ...r }));
    const teachers: SolverTeacher[] = demo.teachers.map((t, idx) => ({ id: idx + 1, ...t }));

    const seating = solveSeating(students, rooms);
    expect(seating.ok).toBe(true);
    if (!seating.ok) return;

    const roster = buildInvigilatorRoster(seating.assignments, teachers, 1);
    expect(roster.ok).toBe(true);
    if (!roster.ok) return;

    expect(roster.zeroDoubleBookings).toBe(true);
    expect(roster.maxMinDiff).toBeLessThanOrEqual(1);
    expect(roster.fairnessScore).toBeGreaterThanOrEqual(90);
  });

  it("respects teacher slot availability and maxDuties", () => {
    const assignments = [
      {
        studentId: 1,
        rollNumber: "R1",
        studentName: "S1",
        department: "CSE",
        roomId: 1,
        roomCode: "A1",
        building: "B1",
        rowIndex: 0,
        colIndex: 0,
        seatLabel: "R1-C1",
        subjectCode: "CS1",
        examDate: "2026-12-15",
        examSlot: "FN",
        reason: "ok"
      },
      {
        studentId: 2,
        rollNumber: "R2",
        studentName: "S2",
        department: "ECE",
        roomId: 2,
        roomCode: "A2",
        building: "B1",
        rowIndex: 0,
        colIndex: 0,
        seatLabel: "R1-C1",
        subjectCode: "EC1",
        examDate: "2026-12-15",
        examSlot: "AN",
        reason: "ok"
      }
    ];

    const teachers: SolverTeacher[] = [
      {
        id: 1,
        employeeId: "T1",
        name: "Only FN",
        department: "CSE",
        availableSlots: "2026-12-15:FN",
        maxDuties: 5
      },
      {
        id: 2,
        employeeId: "T2",
        name: "Only AN",
        department: "ECE",
        availableSlots: "2026-12-15:AN",
        maxDuties: 5
      }
    ];

    const roster = buildInvigilatorRoster(assignments, teachers, 1);
    expect(roster.ok).toBe(true);
    if (!roster.ok) return;

    const fnDuty = roster.duties.find((d) => d.examSlot === "FN");
    const anDuty = roster.duties.find((d) => d.examSlot === "AN");
    expect(fnDuty?.employeeId).toBe("T1");
    expect(anDuty?.employeeId).toBe("T2");
  });

  it("reports infeasible conflict when not enough teachers are available in a slot", () => {
    const assignments = [
      {
        studentId: 1,
        rollNumber: "R1",
        studentName: "S1",
        department: "CSE",
        roomId: 1,
        roomCode: "A1",
        building: "B1",
        rowIndex: 0,
        colIndex: 0,
        seatLabel: "R1-C1",
        subjectCode: "CS1",
        examDate: "2026-12-15",
        examSlot: "FN",
        reason: "ok"
      },
      {
        studentId: 2,
        rollNumber: "R2",
        studentName: "S2",
        department: "ECE",
        roomId: 2,
        roomCode: "A2",
        building: "B1",
        rowIndex: 0,
        colIndex: 0,
        seatLabel: "R1-C1",
        subjectCode: "EC1",
        examDate: "2026-12-15",
        examSlot: "FN",
        reason: "ok"
      }
    ];

    const teachers: SolverTeacher[] = [
      {
        id: 1,
        employeeId: "T1",
        name: "Single Teacher",
        department: "CSE",
        availableSlots: "ALL",
        maxDuties: 5
      }
    ];

    const roster = buildInvigilatorRoster(assignments, teachers, 1);
    expect(roster.ok).toBe(false);
    if (roster.ok) return;
    expect(roster.conflicts[0]?.issue).toContain("invigilators");
  });

  it("scores balanced distributions higher than skewed ones", () => {
    expect(calculateFairnessScore([2, 2, 2, 1])).toBeGreaterThan(
      calculateFairnessScore([6, 0, 0, 0])
    );
  });
});
