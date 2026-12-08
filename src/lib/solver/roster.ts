import type {
  ConflictSuggestion,
  InvigilatorDutyResult,
  RosterOutput,
  SeatAssignmentResult,
  SolverTeacher,
  TeacherDutySummary
} from "./types";

function isTeacherAvailableForSlot(
  teacher: SolverTeacher,
  examDate: string,
  examSlot: string
): boolean {
  const raw = teacher.availableSlots.trim().toUpperCase();
  if (raw === "ALL" || raw === "*") return true;

  const tokens = raw
    .split(/[;,|]/)
    .map((t) => t.trim())
    .filter(Boolean);

  const fullKey = `${examDate}:${examSlot}`.toUpperCase();
  const slotOnly = examSlot.toUpperCase();
  return tokens.includes(fullKey) || tokens.includes(slotOnly);
}

/**
 * Computes a 0-100 roster fairness score based on duty spread (max - min)
 * and standard deviation across teachers.
 */
export function calculateFairnessScore(counts: number[]): number {
  if (counts.length === 0) return 100;
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  const spread = max - min;

  const mean = counts.reduce((acc, c) => acc + c, 0) / counts.length;
  const variance = counts.reduce((acc, c) => acc + (c - mean) ** 2, 0) / counts.length;
  const stdDev = Math.sqrt(variance);

  // Spread <= 1 yields 95-100; higher spreads penalize linearly.
  const spreadPenalty = Math.max(0, spread - 1) * 18;
  const stdPenalty = stdDev * 10;
  return Math.max(0, Math.min(100, Math.round(100 - spreadPenalty - stdPenalty)));
}

/**
 * Assigns invigilators to every active (examDate, examSlot, room) requirement.
 * Enforces:
 * 1. No teacher double-booked in the same (examDate, examSlot).
 * 2. Teacher availability and maxDuties respected.
 * 3. Balanced duty distribution (greedily picks eligible teacher with fewest duties so far).
 */
export function buildInvigilatorRoster(
  assignments: SeatAssignmentResult[],
  teachers: SolverTeacher[],
  invigilatorsPerRoom = 1
): RosterOutput {
  if (teachers.length === 0) {
    return {
      ok: false,
      conflicts: [
        {
          examDate: "N/A",
          examSlot: "N/A",
          issue: "No teachers uploaded",
          details: "Cannot build an invigilation roster without teachers.",
          suggestedFixes: ["Upload a teachers CSV or click 'Load Demo Campus Data'."]
        }
      ]
    };
  }

  // Group unique rooms needed per (examDate, examSlot)
  const slotRooms = new Map<
    string,
    { examDate: string; examSlot: string; rooms: Map<number, string> }
  >();

  for (const a of assignments) {
    const key = `${a.examDate}::${a.examSlot}`;
    let entry = slotRooms.get(key);
    if (!entry) {
      entry = { examDate: a.examDate, examSlot: a.examSlot, rooms: new Map() };
      slotRooms.set(key, entry);
    }
    entry.rooms.set(a.roomId, a.roomCode);
  }

  const sortedSlots = Array.from(slotRooms.values()).sort((a, b) =>
    `${a.examDate} ${a.examSlot}`.localeCompare(`${b.examDate} ${b.examSlot}`)
  );

  const dutyCounts = new Map<number, number>(teachers.map((t) => [t.id, 0]));
  const bookedInSlot = new Map<string, Set<number>>();
  const duties: InvigilatorDutyResult[] = [];
  const conflicts: ConflictSuggestion[] = [];

  // Process hardest/most constrained slots first (fewest eligible teachers per required duty)
  const orderedSlots = [...sortedSlots].sort((a, b) => {
    const availA = teachers.filter((t) =>
      isTeacherAvailableForSlot(t, a.examDate, a.examSlot)
    ).length;
    const availB = teachers.filter((t) =>
      isTeacherAvailableForSlot(t, b.examDate, b.examSlot)
    ).length;
    const slackA = availA - a.rooms.size * invigilatorsPerRoom;
    const slackB = availB - b.rooms.size * invigilatorsPerRoom;
    return slackA - slackB;
  });

  for (const slot of orderedSlots) {
    const slotKey = `${slot.examDate}::${slot.examSlot}`;
    let booked = bookedInSlot.get(slotKey);
    if (!booked) {
      booked = new Set<number>();
      bookedInSlot.set(slotKey, booked);
    }

    const sortedRooms = Array.from(slot.rooms.entries()).sort((a, b) => a[1].localeCompare(b[1]));

    const needed = sortedRooms.length * invigilatorsPerRoom;
    const eligibleCount = teachers.filter(
      (t) =>
        isTeacherAvailableForSlot(t, slot.examDate, slot.examSlot) &&
        (dutyCounts.get(t.id) ?? 0) < t.maxDuties
    ).length;

    if (eligibleCount < needed) {
      conflicts.push({
        examDate: slot.examDate,
        examSlot: slot.examSlot,
        issue: "Insufficient available invigilators",
        details: `${slot.examDate} (${slot.examSlot}) uses ${sortedRooms.length} rooms (${needed} invigilators needed), but only ${eligibleCount} teachers are available and under max duties.`,
        suggestedFixes: [
          `Add at least ${needed - eligibleCount} more teachers or mark existing teachers available for ${slot.examDate}:${slot.examSlot}.`,
          `Consolidate students into fewer rooms if capacity allows.`
        ]
      });
      continue;
    }

    for (const [roomId, roomCode] of sortedRooms) {
      for (let k = 0; k < invigilatorsPerRoom; k++) {
        // Pick eligible teacher not booked in this slot with lowest assigned duty count so far.
        const candidates = teachers
          .filter(
            (t) =>
              !booked.has(t.id) &&
              isTeacherAvailableForSlot(t, slot.examDate, slot.examSlot) &&
              (dutyCounts.get(t.id) ?? 0) < t.maxDuties
          )
          .sort((a, b) => {
            const countDiff = (dutyCounts.get(a.id) ?? 0) - (dutyCounts.get(b.id) ?? 0);
            if (countDiff !== 0) return countDiff;
            return a.employeeId.localeCompare(b.employeeId);
          });

        const chosen = candidates[0];
        if (!chosen) {
          conflicts.push({
            examDate: slot.examDate,
            examSlot: slot.examSlot,
            issue: "No eligible unbooked teacher for room",
            details: `Could not assign invigilator to room ${roomCode} in ${slot.examDate} (${slot.examSlot}).`,
            suggestedFixes: ["Increase teacher maxDuties or add another faculty member."]
          });
          break;
        }

        booked.add(chosen.id);
        dutyCounts.set(chosen.id, (dutyCounts.get(chosen.id) ?? 0) + 1);
        duties.push({
          teacherId: chosen.id,
          employeeId: chosen.employeeId,
          teacherName: chosen.name,
          department: chosen.department,
          roomId,
          roomCode,
          examDate: slot.examDate,
          examSlot: slot.examSlot
        });
      }
    }
  }

  if (conflicts.length > 0) {
    return { ok: false, conflicts };
  }

  // Verify zero double-bookings
  const seenSlotTeacher = new Set<string>();
  let zeroDoubleBookings = true;
  for (const d of duties) {
    const key = `${d.examDate}::${d.examSlot}::${d.teacherId}`;
    if (seenSlotTeacher.has(key)) {
      zeroDoubleBookings = false;
      break;
    }
    seenSlotTeacher.add(key);
  }

  const dutiesPerTeacher: TeacherDutySummary[] = teachers
    .map((t) => ({
      employeeId: t.employeeId,
      name: t.name,
      department: t.department,
      count: dutyCounts.get(t.id) ?? 0
    }))
    .sort((a, b) => b.count - a.count || a.employeeId.localeCompare(b.employeeId));

  const counts = dutiesPerTeacher.map((d) => d.count);
  const maxMinDiff = counts.length > 0 ? Math.max(...counts) - Math.min(...counts) : 0;
  const fairnessScore = calculateFairnessScore(counts);

  return {
    ok: true,
    duties,
    dutiesPerTeacher,
    maxMinDiff,
    fairnessScore,
    zeroDoubleBookings
  };
}
