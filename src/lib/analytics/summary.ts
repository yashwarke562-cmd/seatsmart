import type { StoreData } from "@/lib/store/types";
import { verifySeating } from "./verify";

export function computeAnalytics(store: StoreData) {
  const totalSeats = store.rooms.reduce((n, r) => n + r.capacity, 0);
  const slots = new Map<string, number>();
  const roomUse = new Map<string, number>(); // "slot|roomCode" -> used
  const subjects = new Map<string, number>();
  for (const a of store.seatAssignments) {
    const slot = `${a.examDate} ${a.examSlot}`;
    slots.set(slot, (slots.get(slot) ?? 0) + 1);
    const k = `${slot}|${a.roomCode}`;
    roomUse.set(k, (roomUse.get(k) ?? 0) + 1);
    subjects.set(a.subjectCode, (subjects.get(a.subjectCode) ?? 0) + 1);
  }
  const rooms = store.rooms.map((r) => {
    const peak = Math.max(
      0,
      ...[...roomUse].filter(([k]) => k.endsWith(`|${r.roomCode}`)).map(([, n]) => n)
    );
    return {
      roomCode: r.roomCode,
      capacity: r.capacity,
      peakOccupied: peak,
      vacant: r.capacity - peak,
      utilizationPct: r.capacity ? Math.round((peak / r.capacity) * 100) : 0
    };
  });
  const duties = new Map<string, number>();
  for (const d of store.invigilationDuties) duties.set(d.teacherName, (duties.get(d.teacherName) ?? 0) + 1);
  const present = store.attendance.length;
  const expected = store.seatAssignments.length;
  const check = verifySeating(store.seatAssignments, store.rooms);
  return {
    students: store.students.length,
    teachers: store.teachers.length,
    rooms,
    totalSeats,
    assignedStudents: expected,
    examSlots: [...slots].map(([slot, students]) => ({ slot, students })),
    subjectDistribution: [...subjects].map(([subjectCode, students]) => ({ subjectCode, students })),
    dutyDistribution: [...duties].map(([teacher, count]) => ({ teacher, count })),
    invigilatorAssignments: store.invigilationDuties.length,
    attendance: { present, absent: Math.max(0, expected - present), expected },
    conflicts: check.problems
  };
}

/** Rule-based local assistant: no API key, no internet. */
export function answerQuestion(store: StoreData, question: string): string {
  const q = question.toLowerCase();
  const s = computeAnalytics(store);
  const full = s.rooms.filter((r) => r.capacity > 0 && r.peakOccupied >= r.capacity);
  if (/conflict|clash|problem/.test(q))
    return s.conflicts.length ? `${s.conflicts.length} issue(s): ${s.conflicts.slice(0, 5).join("; ")}` : "No seating conflicts found.";
  if (/full/.test(q))
    return full.length ? `Full rooms: ${full.map((r) => r.roomCode).join(", ")}.` : "No room is full.";
  if (/available|vacant|empty|free/.test(q)) {
    const open = s.rooms.filter((r) => r.vacant > 0);
    return open.length ? open.map((r) => `${r.roomCode}: ${r.vacant} vacant`).join("; ") : "No rooms have vacant seats.";
  }
  if (/invigilator|duty|duties/.test(q)) return `${s.invigilatorAssignments} invigilator duties assigned across ${s.dutyDistribution.length} teacher(s).`;
  if (/utili[sz]ation/.test(q)) {
    const avg = s.rooms.length ? Math.round(s.rooms.reduce((n, r) => n + r.utilizationPct, 0) / s.rooms.length) : 0;
    return `Average peak room utilization is ${avg}%.`;
  }
  if (/attend|present|absent/.test(q)) return `${s.attendance.present} present, ${s.attendance.absent} not yet marked, of ${s.attendance.expected}.`;
  if (/student|assigned|seated/.test(q)) return `${s.assignedStudents} seat assignments exist for ${s.students} students.`;
  return "Try asking about students assigned, rooms with vacant seats, full rooms, invigilators, conflicts, utilization or attendance.";
}
