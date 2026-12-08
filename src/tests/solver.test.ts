import { describe, expect, it } from "vitest";
import { solveSeating, verifySeatingAssignments } from "@/lib/solver/seating";
import type { SolverRoom, SolverStudent } from "@/lib/solver/types";
import { generateDemoCampusData } from "@/lib/store/seed-data";

describe("Seating Solver", () => {
  it("solves the 200-student, 6-room demo campus dataset with zero clashes", () => {
    const demo = generateDemoCampusData();
    const students: SolverStudent[] = demo.students.map((s, idx) => ({ id: idx + 1, ...s }));
    const rooms: SolverRoom[] = demo.rooms.map((r, idx) => ({ id: idx + 1, ...r }));

    const result = solveSeating(students, rooms);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.assignments).toHaveLength(200);
    expect(result.checks.allStudentsSeatedOnce).toBe(true);
    expect(result.checks.capacityRespected).toBe(true);
    expect(result.checks.zeroAdjacentSameSubject).toBe(true);
  });

  it("handles exact checkerboard saturation (13 vs 12 in a 5x5 room)", () => {
    const rooms: SolverRoom[] = [
      { id: 1, roomCode: "R1", building: "Main", rows: 5, cols: 5, capacity: 25 }
    ];
    const students: SolverStudent[] = [
      ...Array.from({ length: 13 }, (_, i) => ({
        id: i + 1,
        rollNumber: `A-${i + 1}`,
        name: `Student A${i + 1}`,
        department: "CSE",
        subjectCode: "CS101",
        examDate: "2026-12-15",
        examSlot: "FN"
      })),
      ...Array.from({ length: 12 }, (_, i) => ({
        id: 100 + i,
        rollNumber: `B-${i + 1}`,
        name: `Student B${i + 1}`,
        department: "ECE",
        subjectCode: "EC102",
        examDate: "2026-12-15",
        examSlot: "FN"
      }))
    ];

    const result = solveSeating(students, rooms);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(verifySeatingAssignments(students, rooms, result.assignments)).toEqual({
      capacityRespected: true,
      zeroAdjacentSameSubject: true,
      allStudentsSeatedOnce: true
    });
  });

  it("handles uneven 3-subject packing (40, 35, 25 in a 10x10 room)", () => {
    const rooms: SolverRoom[] = [
      { id: 1, roomCode: "H1", building: "Block A", rows: 10, cols: 10, capacity: 100 }
    ];
    const counts = [
      { code: "S1", n: 40 },
      { code: "S2", n: 35 },
      { code: "S3", n: 25 }
    ];
    let id = 1;
    const students: SolverStudent[] = counts.flatMap((c) =>
      Array.from({ length: c.n }, () => {
        const cur = id++;
        return {
          id: cur,
          rollNumber: `R-${cur}`,
          name: `Student ${cur}`,
          department: "GEN",
          subjectCode: c.code,
          examDate: "2026-12-15",
          examSlot: "FN"
        };
      })
    );

    const result = solveSeating(students, rooms);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.checks.zeroAdjacentSameSubject).toBe(true);
    expect(result.checks.allStudentsSeatedOnce).toBe(true);
  });

  it("returns conflict report with suggested fixes when capacity is exceeded", () => {
    const rooms: SolverRoom[] = [
      { id: 1, roomCode: "R1", building: "Main", rows: 2, cols: 2, capacity: 4 }
    ];
    const students: SolverStudent[] = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      rollNumber: `R-${i + 1}`,
      name: `S${i + 1}`,
      department: "CSE",
      subjectCode: i % 2 === 0 ? "CS1" : "EC1",
      examDate: "2026-12-15",
      examSlot: "FN"
    }));

    const result = solveSeating(students, rooms);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.conflicts[0]?.issue).toContain("capacity");
    expect(result.conflicts[0]?.suggestedFixes.length).toBeGreaterThan(0);
  });

  it("returns conflict report when a single subject exceeds checkerboard bound", () => {
    const rooms: SolverRoom[] = [
      { id: 1, roomCode: "R1", building: "Main", rows: 4, cols: 4, capacity: 16 }
    ];
    const students: SolverStudent[] = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      rollNumber: `R-${i + 1}`,
      name: `S${i + 1}`,
      department: "CSE",
      subjectCode: "CS101",
      examDate: "2026-12-15",
      examSlot: "FN"
    }));

    const result = solveSeating(students, rooms);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.conflicts[0]?.issue).toContain("checkerboard");
    expect(result.conflicts[0]?.suggestedFixes.length).toBeGreaterThan(0);
  });

  it("handles empty inputs and tricky multi-room non-square grids where greedy needs parity repair", () => {
    expect(solveSeating([], []).ok).toBe(false);
    expect(
      solveSeating(
        [
          {
            id: 1,
            rollNumber: "R1",
            name: "S1",
            department: "CSE",
            subjectCode: "CS1",
            examDate: "2026-12-15",
            examSlot: "FN"
          }
        ],
        []
      ).ok
    ).toBe(false);

    // 2x4 room (capacity 8): max independent set = 4; 3x2 + 2 triggers repair if greedy corners
    const rooms: SolverRoom[] = [
      { id: 1, roomCode: "R1", building: "Main", rows: 2, cols: 4, capacity: 8 },
      { id: 2, roomCode: "R2", building: "Main", rows: 2, cols: 3, capacity: 5 }
    ];
    const students: SolverStudent[] = [
      ...Array.from({ length: 7 }, (_, i) => ({
        id: i + 1,
        rollNumber: `S1-${i + 1}`,
        name: `S1 ${i + 1}`,
        department: "CSE",
        subjectCode: "CS1",
        examDate: "2026-12-15",
        examSlot: "FN"
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        id: 20 + i,
        rollNumber: `S2-${i + 1}`,
        name: `S2 ${i + 1}`,
        department: "ECE",
        subjectCode: "EC1",
        examDate: "2026-12-15",
        examSlot: "FN"
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        id: 40 + i,
        rollNumber: `S3-${i + 1}`,
        name: `S3 ${i + 1}`,
        department: "ME",
        subjectCode: "ME1",
        examDate: "2026-12-15",
        examSlot: "FN"
      }))
    ];

    const res = solveSeating(students, rooms);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.checks.zeroAdjacentSameSubject).toBe(true);
    expect(res.checks.capacityRespected).toBe(true);
  });

  it("solves 5,200 students across 40 rooms in under 1 second", () => {
    const rooms: SolverRoom[] = Array.from({ length: 40 }, (_, i) => ({
      id: i + 1,
      roomCode: `HALL-${i + 1}`,
      building: "Mega Complex",
      rows: 10,
      cols: 15,
      capacity: 150
    }));

    const subjects = ["CS1", "EC1", "ME1", "CE1", "MA1", "PH1", "CH1", "EE1"];
    const students: SolverStudent[] = Array.from({ length: 5200 }, (_, i) => ({
      id: i + 1,
      rollNumber: `B26-${String(i + 1).padStart(4, "0")}`,
      name: `Student ${i + 1}`,
      department: "ENG",
      subjectCode: subjects[i % subjects.length]!,
      examDate: "2026-12-18",
      examSlot: "FN"
    }));

    const result = solveSeating(students, rooms);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.assignments).toHaveLength(5200);
    expect(result.durationMs).toBeLessThan(1000);
    expect(result.checks.zeroAdjacentSameSubject).toBe(true);
    expect(result.checks.capacityRespected).toBe(true);
  });
});
