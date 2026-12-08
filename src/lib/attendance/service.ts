import type { SeatAssignmentRecord, StoreData } from "@/lib/store/types";

/** QR payload for one exam assignment. Contents are only a lookup key; the server re-checks it. */
export function buildQrToken(a: Pick<SeatAssignmentRecord, "studentId" | "examDate" | "examSlot">): string {
  return `SS1|${a.studentId}|${a.examDate}|${a.examSlot}`;
}

export type MarkResult =
  | { ok: true; record: StoreData["attendance"][number] }
  | { ok: false; code: "INVALID_QR" | "NOT_FOUND" | "DUPLICATE"; message: string };

/** Pure helper: validates a scanned token against saved data and returns the record to add. */
export function markAttendance(draft: StoreData, token: string, nextId: () => number, now = new Date()): MarkResult {
  const parts = token.trim().split("|");
  if (parts.length !== 4 || parts[0] !== "SS1" || !/^\d+$/.test(parts[1] ?? "")) {
    return { ok: false, code: "INVALID_QR", message: "This is not a SeatSmart QR code." };
  }
  const [, id, examDate, examSlot] = parts as [string, string, string, string];
  const a = draft.seatAssignments.find(
    (x) => x.studentId === Number(id) && x.examDate === examDate && x.examSlot === examSlot
  );
  if (!a) return { ok: false, code: "NOT_FOUND", message: "No matching seat assignment found." };
  if (draft.attendance.some((r) => r.studentId === a.studentId && r.examDate === examDate && r.examSlot === examSlot)) {
    return { ok: false, code: "DUPLICATE", message: `${a.studentName} is already marked present.` };
  }
  const record = {
    id: nextId(),
    studentId: a.studentId,
    rollNumber: a.rollNumber,
    studentName: a.studentName,
    roomCode: a.roomCode,
    seatLabel: a.seatLabel,
    subjectCode: a.subjectCode,
    examDate,
    examSlot,
    markedAt: now.toISOString()
  };
  draft.attendance.push(record);
  return { ok: true, record };
}
