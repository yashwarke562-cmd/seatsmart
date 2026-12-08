import { describe, expect, it } from "vitest";
import { emptyStore } from "@/lib/store";
import type { SeatAssignmentRecord } from "@/lib/store/types";
import { verifySeating } from "@/lib/analytics/verify";
import { answerQuestion, computeAnalytics } from "@/lib/analytics/summary";
import { buildQrToken, markAttendance } from "@/lib/attendance/service";

const room = { id: 1, roomCode: "R1", building: "A", rows: 2, cols: 2, capacity: 4 };
const seat = (id: number, r: number, c: number, subject: string): SeatAssignmentRecord => ({
  id, studentId: id, rollNumber: `S${id}`, studentName: `Student ${id}`, department: "CE", roomId: 1,
  roomCode: "R1", building: "A", rowIndex: r, colIndex: c, seatLabel: `${r}${c}`, subjectCode: subject,
  examDate: "2026-12-10", examSlot: "AM", reason: ""
});

describe("verifySeating", () => {
  it("accepts a valid checkerboard plan", () => {
    const plan = [seat(1, 0, 0, "A"), seat(2, 0, 1, "B"), seat(3, 1, 0, "B"), seat(4, 1, 1, "A")];
    expect(verifySeating(plan, [room]).ok).toBe(true);
  });
  it("rejects adjacent same-subject students and double-booked seats", () => {
    expect(verifySeating([seat(1, 0, 0, "A"), seat(2, 0, 1, "A")], [room]).ok).toBe(false);
    expect(verifySeating([seat(1, 0, 0, "A"), seat(2, 0, 0, "B")], [room]).ok).toBe(false);
  });
});

describe("QR attendance", () => {
  it("marks once and blocks duplicates and forged tokens", () => {
    const store = emptyStore();
    store.seatAssignments.push(seat(1, 0, 0, "A"));
    let id = 1;
    const token = buildQrToken(store.seatAssignments[0]!);
    expect(markAttendance(store, token, () => id++).ok).toBe(true);
    const dup = markAttendance(store, token, () => id++);
    expect(dup.ok === false && dup.code).toBe("DUPLICATE");
    const bad = markAttendance(store, "hello", () => id++);
    expect(bad.ok === false && bad.code).toBe("INVALID_QR");
    expect(store.attendance).toHaveLength(1);
  });
});

describe("analytics and assistant", () => {
  it("uses real data", () => {
    const store = emptyStore();
    store.rooms.push(room);
    store.seatAssignments.push(seat(1, 0, 0, "A"), seat(2, 0, 1, "B"));
    expect(computeAnalytics(store).rooms[0]?.utilizationPct).toBe(50);
    expect(answerQuestion(store, "which rooms have vacant seats?")).toContain("R1: 2 vacant");
  });
});

describe("reset", () => {
  it("emptyStore has no records", () => {
    const s = emptyStore();
    expect([s.students, s.rooms, s.teachers, s.seatAssignments, s.invigilationDuties, s.attendance].every((a) => a.length === 0)).toBe(true);
  });
});
