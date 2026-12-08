import type {
  ConflictSuggestion,
  SeatAssignmentResult,
  SeatingSolveOutput,
  SeatingVerification,
  SolverRoom,
  SolverStudent
} from "./types";

interface SubjectBucket {
  subjectCode: string;
  students: SolverStudent[];
  cursor: number;
}

interface ActiveSeat {
  roomIdx: number;
  r: number;
  c: number;
}

/**
 * Binary max-heap ordered by remaining unseated students in a subject bucket.
 * Keeps per-seat subject selection O(log S) so 5,000+ students solve in milliseconds.
 */
class SubjectMaxHeap {
  private heap: SubjectBucket[] = [];

  push(bucket: SubjectBucket): void {
    this.heap.push(bucket);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): SubjectBucket | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0 && last) {
      this.heap[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  get size(): number {
    return this.heap.length;
  }

  private remaining(bucket: SubjectBucket): number {
    return bucket.students.length - bucket.cursor;
  }

  private compare(a: SubjectBucket, b: SubjectBucket): number {
    const diff = this.remaining(a) - this.remaining(b);
    if (diff !== 0) return diff;
    // Deterministic tie-breaker by subjectCode
    return b.subjectCode.localeCompare(a.subjectCode);
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      const cur = this.heap[idx];
      const par = this.heap[parent];
      if (!cur || !par || this.compare(cur, par) <= 0) break;
      this.heap[idx] = par;
      this.heap[parent] = cur;
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.heap.length;
    while (true) {
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      let largest = idx;

      const cur = this.heap[largest];
      const leftItem = left < len ? this.heap[left] : undefined;
      const rightItem = right < len ? this.heap[right] : undefined;

      if (leftItem && cur && this.compare(leftItem, cur) > 0) {
        largest = left;
      }
      const best = this.heap[largest];
      if (rightItem && best && this.compare(rightItem, best) > 0) {
        largest = right;
      }
      if (largest === idx) break;
      const swapA = this.heap[idx];
      const swapB = this.heap[largest];
      if (!swapA || !swapB) break;
      this.heap[idx] = swapB;
      this.heap[largest] = swapA;
      idx = largest;
    }
  }
}

export function formatSeatLabel(rowIndex: number, colIndex: number): string {
  return `R${rowIndex + 1}-C${colIndex + 1}`;
}

function buildActiveRoomSeats(room: SolverRoom): {
  seats: ActiveSeat[];
  p0Count: number;
  p1Count: number;
} {
  const maxSeats = Math.min(room.capacity, room.rows * room.cols);
  const seats: ActiveSeat[] = [];
  let p0Count = 0;
  let p1Count = 0;

  for (let r = 0; r < room.rows && seats.length < maxSeats; r++) {
    for (let c = 0; c < room.cols && seats.length < maxSeats; c++) {
      seats.push({ roomIdx: 0, r, c });
      if ((r + c) % 2 === 0) p0Count += 1;
      else p1Count += 1;
    }
  }

  return { seats, p0Count, p1Count };
}

function makeRoomGrids(rooms: SolverRoom[]): (SolverStudent | null)[][][] {
  return rooms.map((room) =>
    Array.from({ length: room.rows }, () => Array<SolverStudent | null>(room.cols).fill(null))
  );
}

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1]
] as const;

function hasSameSubjectNeighbor(
  grid: (SolverStudent | null)[][],
  r: number,
  c: number,
  subjectCode: string
): boolean {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  for (const [dr, dc] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
      const neighbor = grid[nr]?.[nc];
      if (neighbor && neighbor.subjectCode === subjectCode) {
        return true;
      }
    }
  }
  return false;
}

function buildReasonText(
  grid: (SolverStudent | null)[][],
  room: SolverRoom,
  r: number,
  c: number,
  student: SolverStudent
): string {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const neighborSubjects = new Set<string>();

  for (const [dr, dc] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
      const neighbor = grid[nr]?.[nc];
      if (neighbor) neighborSubjects.add(neighbor.subjectCode);
    }
  }

  const parityLabel = (r + c) % 2 === 0 ? "even" : "odd";
  const neighborNote =
    neighborSubjects.size > 0
      ? `adjacent seats hold ${Array.from(neighborSubjects).sort().join(", ")}`
      : "no occupied adjacent seats";

  return `Assigned to ${room.roomCode}, Seat ${formatSeatLabel(r, c)} (${parityLabel} parity grid); zero 4-directional clashes with ${student.subjectCode} (${neighborNote}).`;
}

/**
 * Pass 1: Row-major greedy placement picking the largest remaining subject
 * that does not match the top or left neighbor.
 */
function tryGreedyMaxRemaining(
  slotStudents: SolverStudent[],
  rooms: SolverRoom[]
): (SolverStudent | null)[][][] | null {
  const grouped = new Map<string, SolverStudent[]>();
  for (const s of slotStudents) {
    const list = grouped.get(s.subjectCode);
    if (list) list.push(s);
    else grouped.set(s.subjectCode, [s]);
  }

  const heap = new SubjectMaxHeap();
  for (const [subjectCode, list] of grouped.entries()) {
    const sorted = [...list].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
    heap.push({ subjectCode, students: sorted, cursor: 0 });
  }

  const grids = makeRoomGrids(rooms);
  let remainingTotal = slotStudents.length;

  for (let roomIdx = 0; roomIdx < rooms.length && remainingTotal > 0; roomIdx++) {
    const room = rooms[roomIdx]!;
    const grid = grids[roomIdx]!;
    const maxSeats = Math.min(room.capacity, room.rows * room.cols);
    let placedInRoom = 0;

    for (let r = 0; r < room.rows && placedInRoom < maxSeats && remainingTotal > 0; r++) {
      for (let c = 0; c < room.cols && placedInRoom < maxSeats && remainingTotal > 0; c++) {
        const upSubject = r > 0 ? grid[r - 1]?.[c]?.subjectCode : undefined;
        const leftSubject = c > 0 ? grid[r]?.[c - 1]?.subjectCode : undefined;

        const skipped: SubjectBucket[] = [];
        let chosen: SubjectBucket | undefined;

        while (heap.size > 0) {
          const candidate = heap.pop()!;
          if (candidate.subjectCode !== upSubject && candidate.subjectCode !== leftSubject) {
            chosen = candidate;
            break;
          }
          skipped.push(candidate);
        }

        for (const item of skipped) heap.push(item);

        if (!chosen) {
          return null;
        }

        const student = chosen.students[chosen.cursor]!;
        chosen.cursor += 1;
        if (chosen.cursor < chosen.students.length) {
          heap.push(chosen);
        }

        grid[r]![c] = student;
        placedInRoom += 1;
        remainingTotal -= 1;
      }
    }
  }

  return remainingTotal === 0 ? grids : null;
}

/**
 * Pass 2: Bipartite parity-class placement + local swap repair.
 * Guarantees placement whenever a single subject equals the full checkerboard independent set.
 */
function tryParityPlacementWithRepair(
  slotStudents: SolverStudent[],
  rooms: SolverRoom[]
): (SolverStudent | null)[][][] | null {
  const grouped = new Map<string, SolverStudent[]>();
  for (const s of slotStudents) {
    const list = grouped.get(s.subjectCode);
    if (list) list.push(s);
    else grouped.set(s.subjectCode, [s]);
  }

  const sortedSubjects = Array.from(grouped.entries())
    .map(([subjectCode, list]) => ({
      subjectCode,
      students: [...list].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber))
    }))
    .sort(
      (a, b) => b.students.length - a.students.length || a.subjectCode.localeCompare(b.subjectCode)
    );

  const majorSeats: { roomIdx: number; r: number; c: number }[] = [];
  const minorSeats: { roomIdx: number; r: number; c: number }[] = [];

  for (let roomIdx = 0; roomIdx < rooms.length; roomIdx++) {
    const room = rooms[roomIdx]!;
    const { seats, p0Count, p1Count } = buildActiveRoomSeats(room);
    const majorParity = p0Count >= p1Count ? 0 : 1;

    for (const seat of seats) {
      if ((seat.r + seat.c) % 2 === majorParity) {
        majorSeats.push({ roomIdx, r: seat.r, c: seat.c });
      } else {
        minorSeats.push({ roomIdx, r: seat.r, c: seat.c });
      }
    }
  }

  // Place minor seats in reverse room/position order so a subject spanning major->minor ends up far apart.
  minorSeats.reverse();
  const orderedSeats = [...majorSeats, ...minorSeats];
  const flatStudents = sortedSubjects.flatMap((b) => b.students);

  if (flatStudents.length > orderedSeats.length) return null;

  const grids = makeRoomGrids(rooms);
  const occupiedList: { roomIdx: number; r: number; c: number }[] = [];

  for (let i = 0; i < flatStudents.length; i++) {
    const seat = orderedSeats[i]!;
    grids[seat.roomIdx]![seat.r]![seat.c] = flatStudents[i]!;
    occupiedList.push(seat);
  }

  // Local swap repair pass: fix any 4-directional adjacency clash via O(1) swap check.
  for (let pass = 0; pass < 3; pass++) {
    let clashesFound = 0;
    for (const pos of occupiedList) {
      const grid = grids[pos.roomIdx]!;
      const student = grid[pos.r]?.[pos.c];
      if (!student) continue;
      if (!hasSameSubjectNeighbor(grid, pos.r, pos.c, student.subjectCode)) continue;

      clashesFound += 1;
      let fixed = false;
      for (const other of occupiedList) {
        if (other.roomIdx === pos.roomIdx && other.r === pos.r && other.c === pos.c) continue;
        const otherGrid = grids[other.roomIdx]!;
        const otherStudent = otherGrid[other.r]?.[other.c];
        if (!otherStudent || otherStudent.subjectCode === student.subjectCode) continue;

        // Temporarily swap and verify neither seat has a neighbor clash
        grid[pos.r]![pos.c] = otherStudent;
        otherGrid[other.r]![other.c] = student;

        const okHere = !hasSameSubjectNeighbor(grid, pos.r, pos.c, otherStudent.subjectCode);
        const okThere = !hasSameSubjectNeighbor(otherGrid, other.r, other.c, student.subjectCode);

        if (okHere && okThere) {
          fixed = true;
          break;
        }

        // Revert swap
        grid[pos.r]![pos.c] = student;
        otherGrid[other.r]![other.c] = otherStudent;
      }

      if (!fixed) {
        // Also try moving into an unused active seat if room capacity permits
        for (let i = flatStudents.length; i < orderedSeats.length; i++) {
          const emptySeat = orderedSeats[i]!;
          const emptyGrid = grids[emptySeat.roomIdx]!;
          if (emptyGrid[emptySeat.r]?.[emptySeat.c] !== null) continue;
          if (!hasSameSubjectNeighbor(emptyGrid, emptySeat.r, emptySeat.c, student.subjectCode)) {
            emptyGrid[emptySeat.r]![emptySeat.c] = student;
            grid[pos.r]![pos.c] = null;
            pos.roomIdx = emptySeat.roomIdx;
            pos.r = emptySeat.r;
            pos.c = emptySeat.c;
            fixed = true;
            break;
          }
        }
      }
    }
    if (clashesFound === 0) break;
  }

  return grids;
}

export function verifySeatingAssignments(
  students: SolverStudent[],
  rooms: SolverRoom[],
  assignments: SeatAssignmentResult[]
): SeatingVerification {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  // Check 1: every student seated exactly once
  const seatedIds = new Set<number>();
  let allStudentsSeatedOnce = assignments.length === students.length;
  for (const a of assignments) {
    if (seatedIds.has(a.studentId)) {
      allStudentsSeatedOnce = false;
      break;
    }
    seatedIds.add(a.studentId);
  }
  if (allStudentsSeatedOnce) {
    for (const s of students) {
      if (!seatedIds.has(s.id)) {
        allStudentsSeatedOnce = false;
        break;
      }
    }
  }

  // Check 2 & 3: room capacity & 4-directional adjacency per (examDate, examSlot)
  let capacityRespected = true;
  let zeroAdjacentSameSubject = true;

  const bySlotAndRoom = new Map<string, SeatAssignmentResult[]>();
  for (const a of assignments) {
    const key = `${a.examDate}::${a.examSlot}::${a.roomId}`;
    const list = bySlotAndRoom.get(key);
    if (list) list.push(a);
    else bySlotAndRoom.set(key, [a]);
  }

  for (const list of bySlotAndRoom.values()) {
    const first = list[0];
    if (!first) continue;
    const room = roomMap.get(first.roomId);
    if (!room || list.length > room.capacity || list.length > room.rows * room.cols) {
      capacityRespected = false;
      break;
    }

    const posMap = new Map<string, string>();
    for (const a of list) {
      if (a.rowIndex < 0 || a.rowIndex >= room.rows || a.colIndex < 0 || a.colIndex >= room.cols) {
        capacityRespected = false;
        break;
      }
      const posKey = `${a.rowIndex},${a.colIndex}`;
      if (posMap.has(posKey)) {
        capacityRespected = false;
        break;
      }
      posMap.set(posKey, a.subjectCode);
    }

    for (const a of list) {
      for (const [dr, dc] of DIRS) {
        const neighborSubj = posMap.get(`${a.rowIndex + dr},${a.colIndex + dc}`);
        if (neighborSubj && neighborSubj === a.subjectCode) {
          zeroAdjacentSameSubject = false;
          break;
        }
      }
      if (!zeroAdjacentSameSubject) break;
    }
    if (!capacityRespected || !zeroAdjacentSameSubject) break;
  }

  return {
    capacityRespected,
    zeroAdjacentSameSubject,
    allStudentsSeatedOnce
  };
}

/**
 * Pure seating chart solver.
 * Complexity: O(N log S + R*C) per exam slot where N = students, S = distinct subjects, R*C = seats.
 * Handles 5,000+ students in well under 1 second.
 */
export function solveSeating(students: SolverStudent[], rooms: SolverRoom[]): SeatingSolveOutput {
  const start = performance.now();

  if (students.length === 0) {
    return {
      ok: false,
      conflicts: [
        {
          examDate: "N/A",
          examSlot: "N/A",
          issue: "No students uploaded",
          details: "Cannot generate a seating chart with 0 students.",
          suggestedFixes: ["Upload a students CSV or click 'Load Demo Campus Data'."]
        }
      ],
      durationMs: Math.round(performance.now() - start)
    };
  }

  if (rooms.length === 0) {
    return {
      ok: false,
      conflicts: [
        {
          examDate: "N/A",
          examSlot: "N/A",
          issue: "No rooms configured",
          details: "Cannot generate a seating chart with 0 rooms.",
          suggestedFixes: ["Upload a rooms CSV or click 'Load Demo Campus Data'."]
        }
      ],
      durationMs: Math.round(performance.now() - start)
    };
  }

  // Sort rooms deterministically (largest capacity first helps pack efficiently)
  const sortedRooms = [...rooms].sort(
    (a, b) => b.capacity - a.capacity || a.roomCode.localeCompare(b.roomCode)
  );

  // Precompute global checkerboard independent set capacity across rooms
  let totalCapacity = 0;
  let maxIndependentCapacity = 0;
  for (const room of sortedRooms) {
    const usable = Math.min(room.capacity, room.rows * room.cols);
    totalCapacity += usable;
    const { p0Count, p1Count } = buildActiveRoomSeats(room);
    maxIndependentCapacity += Math.max(p0Count, p1Count);
  }

  // Group students by exam session (examDate + examSlot)
  const slotsMap = new Map<
    string,
    { examDate: string; examSlot: string; students: SolverStudent[] }
  >();
  for (const s of students) {
    const key = `${s.examDate}::${s.examSlot}`;
    const existing = slotsMap.get(key);
    if (existing) existing.students.push(s);
    else slotsMap.set(key, { examDate: s.examDate, examSlot: s.examSlot, students: [s] });
  }

  const sortedSlots = Array.from(slotsMap.values()).sort((a, b) =>
    `${a.examDate} ${a.examSlot}`.localeCompare(`${b.examDate} ${b.examSlot}`)
  );

  const conflicts: ConflictSuggestion[] = [];
  const allAssignments: SeatAssignmentResult[] = [];
  const usedRoomIds = new Set<number>();

  for (const slot of sortedSlots) {
    if (slot.students.length > totalCapacity) {
      const deficit = slot.students.length - totalCapacity;
      conflicts.push({
        examDate: slot.examDate,
        examSlot: slot.examSlot,
        issue: "Insufficient total room capacity",
        details: `${slot.students.length} students are scheduled in ${slot.examDate} (${slot.examSlot}), but total usable room capacity is ${totalCapacity} (short by ${deficit} seats).`,
        suggestedFixes: [
          `Add room(s) providing at least ${deficit} additional seats.`,
          `Move ${deficit} or more students from ${slot.examDate} (${slot.examSlot}) to a less crowded exam slot.`
        ]
      });
      continue;
    }

    const subjectCounts = new Map<string, number>();
    for (const s of slot.students) {
      subjectCounts.set(s.subjectCode, (subjectCounts.get(s.subjectCode) ?? 0) + 1);
    }

    let bottleneckSubject = "";
    let bottleneckCount = 0;
    for (const [subj, cnt] of subjectCounts.entries()) {
      if (cnt > bottleneckCount) {
        bottleneckCount = cnt;
        bottleneckSubject = subj;
      }
    }

    if (bottleneckCount > maxIndependentCapacity) {
      const excess = bottleneckCount - maxIndependentCapacity;
      conflicts.push({
        examDate: slot.examDate,
        examSlot: slot.examSlot,
        issue: `Subject ${bottleneckSubject} exceeds checkerboard non-adjacency bound`,
        details: `Subject ${bottleneckSubject} has ${bottleneckCount} students in ${slot.examDate} (${slot.examSlot}), but at most ${maxIndependentCapacity} students of a single subject can sit without 4-directional adjacency across current rooms.`,
        suggestedFixes: [
          `Move at least ${excess} students of ${bottleneckSubject} to another exam slot or date.`,
          `Add another exam hall with at least ${excess * 2} seats so checkerboard spacing can accommodate ${bottleneckSubject}.`
        ]
      });
      continue;
    }

    // Attempt Pass 1 (Greedy Max-Remaining) then Pass 2 (Parity + Local Swap Repair)
    let grids = tryGreedyMaxRemaining(slot.students, sortedRooms);
    let slotAssignments = grids ? extractAssignments(grids, sortedRooms) : null;

    if (!slotAssignments || !verifySlotGridValid(slot.students, sortedRooms, slotAssignments)) {
      grids = tryParityPlacementWithRepair(slot.students, sortedRooms);
      slotAssignments = grids ? extractAssignments(grids, sortedRooms) : null;
    }

    if (!slotAssignments || !verifySlotGridValid(slot.students, sortedRooms, slotAssignments)) {
      conflicts.push({
        examDate: slot.examDate,
        examSlot: slot.examSlot,
        issue: "Unable to satisfy 4-directional non-adjacency constraint",
        details: `The subject distribution in ${slot.examDate} (${slot.examSlot}) (largest subject: ${bottleneckSubject} with ${bottleneckCount} students) could not be packed without an adjacent clash in the available room grids.`,
        suggestedFixes: [
          `Add 1 extra room or increase room capacity by ~10% to create buffer seats between subjects.`,
          `Split ${bottleneckSubject} across two different exam slots.`
        ]
      });
      continue;
    }

    for (const a of slotAssignments) {
      usedRoomIds.add(a.roomId);
      allAssignments.push(a);
    }
  }

  if (conflicts.length > 0) {
    return {
      ok: false,
      conflicts,
      durationMs: Math.round(performance.now() - start)
    };
  }

  const checks = verifySeatingAssignments(students, sortedRooms, allAssignments);
  if (
    !checks.allStudentsSeatedOnce ||
    !checks.capacityRespected ||
    !checks.zeroAdjacentSameSubject
  ) {
    return {
      ok: false,
      conflicts: [
        {
          examDate: "ALL",
          examSlot: "ALL",
          issue: "Post-solve verification failed",
          details: "One or more hard seating constraints did not pass verification.",
          suggestedFixes: ["Verify room grid dimensions (rows * cols >= capacity) and re-run."]
        }
      ],
      durationMs: Math.round(performance.now() - start)
    };
  }

  return {
    ok: true,
    assignments: allAssignments,
    durationMs: Math.round(performance.now() - start),
    roomsUsedCount: usedRoomIds.size,
    checks
  };
}

function extractAssignments(
  grids: (SolverStudent | null)[][][],
  rooms: SolverRoom[]
): SeatAssignmentResult[] {
  const results: SeatAssignmentResult[] = [];
  for (let roomIdx = 0; roomIdx < rooms.length; roomIdx++) {
    const room = rooms[roomIdx]!;
    const grid = grids[roomIdx]!;
    for (let r = 0; r < room.rows; r++) {
      for (let c = 0; c < room.cols; c++) {
        const student = grid[r]?.[c];
        if (!student) continue;
        results.push({
          studentId: student.id,
          rollNumber: student.rollNumber,
          studentName: student.name,
          department: student.department,
          roomId: room.id,
          roomCode: room.roomCode,
          building: room.building,
          rowIndex: r,
          colIndex: c,
          seatLabel: formatSeatLabel(r, c),
          subjectCode: student.subjectCode,
          examDate: student.examDate,
          examSlot: student.examSlot,
          reason: buildReasonText(grid, room, r, c, student)
        });
      }
    }
  }
  return results;
}

function verifySlotGridValid(
  slotStudents: SolverStudent[],
  rooms: SolverRoom[],
  assignments: SeatAssignmentResult[]
): boolean {
  const checks = verifySeatingAssignments(slotStudents, rooms, assignments);
  return checks.allStudentsSeatedOnce && checks.capacityRespected && checks.zeroAdjacentSameSubject;
}
