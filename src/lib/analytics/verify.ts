import type { SeatAssignmentRecord, StoreData } from "@/lib/store/types";

export interface VerifyResult {
  ok: boolean;
  problems: string[];
}

const slotKey = (a: { examDate: string; examSlot: string }) => `${a.examDate}|${a.examSlot}`;

/**
 * Independent post-check of a saved seating plan: every student once per exam slot,
 * no seat used twice, seats inside the room, and no two same-subject students side by side
 * (left/right/front/back). Used before restoring a backup so an invalid plan is never saved.
 */
export function verifySeating(
  assignments: SeatAssignmentRecord[],
  rooms: StoreData["rooms"]
): VerifyResult {
  const problems: string[] = [];
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const seatOwner = new Map<string, SeatAssignmentRecord>();
  const studentSlots = new Set<string>();

  for (const a of assignments) {
    const room = roomById.get(a.roomId);
    if (!room) {
      problems.push(`${a.rollNumber}: room ${a.roomCode} does not exist`);
      continue;
    }
    if (a.rowIndex < 0 || a.colIndex < 0 || a.rowIndex >= room.rows || a.colIndex >= room.cols) {
      problems.push(`${a.rollNumber}: seat ${a.seatLabel} is outside ${a.roomCode}`);
    }
    const seatKey = `${slotKey(a)}|${a.roomId}|${a.rowIndex}|${a.colIndex}`;
    if (seatOwner.has(seatKey)) problems.push(`Seat ${a.seatLabel} in ${a.roomCode} used twice`);
    seatOwner.set(seatKey, a);
    const sKey = `${slotKey(a)}|${a.studentId}`;
    if (studentSlots.has(sKey)) problems.push(`${a.rollNumber} seated twice in ${slotKey(a)}`);
    studentSlots.add(sKey);
  }

  for (const a of assignments) {
    for (const [dr, dc] of [
      [0, 1],
      [1, 0]
    ] as const) {
      const other = seatOwner.get(
        `${slotKey(a)}|${a.roomId}|${a.rowIndex + dr}|${a.colIndex + dc}`
      );
      if (other && other.subjectCode === a.subjectCode) {
        problems.push(
          `${a.rollNumber} and ${other.rollNumber} (${a.subjectCode}) are adjacent in ${a.roomCode}`
        );
      }
    }
  }

  const perRoom = new Map<string, number>();
  for (const a of assignments) {
    const k = `${slotKey(a)}|${a.roomId}`;
    perRoom.set(k, (perRoom.get(k) ?? 0) + 1);
  }
  for (const [k, n] of perRoom) {
    const room = roomById.get(Number(k.split("|")[2]));
    if (room && n > room.capacity) problems.push(`${room.roomCode} over capacity (${n}/${room.capacity})`);
  }
  return { ok: problems.length === 0, problems };
}
