export interface SolverStudent {
  id: number;
  rollNumber: string;
  name: string;
  department: string;
  subjectCode: string;
  examDate: string;
  examSlot: string;
}

export interface SolverRoom {
  id: number;
  roomCode: string;
  building: string;
  rows: number;
  cols: number;
  capacity: number;
}

export interface SolverTeacher {
  id: number;
  employeeId: string;
  name: string;
  department: string;
  availableSlots: string; // "ALL" or semicolon-separated "YYYY-MM-DD:SLOT" or "SLOT"
  maxDuties: number;
}

export interface SeatAssignmentResult {
  studentId: number;
  rollNumber: string;
  studentName: string;
  department: string;
  roomId: number;
  roomCode: string;
  building: string;
  rowIndex: number;
  colIndex: number;
  seatLabel: string;
  subjectCode: string;
  examDate: string;
  examSlot: string;
  reason: string;
}

export interface ConflictSuggestion {
  examDate: string;
  examSlot: string;
  issue: string;
  details: string;
  suggestedFixes: string[];
}

export interface SeatingVerification {
  capacityRespected: boolean;
  zeroAdjacentSameSubject: boolean;
  allStudentsSeatedOnce: boolean;
}

export type SeatingSolveOutput =
  | {
      ok: true;
      assignments: SeatAssignmentResult[];
      durationMs: number;
      roomsUsedCount: number;
      checks: SeatingVerification;
    }
  | {
      ok: false;
      conflicts: ConflictSuggestion[];
      durationMs: number;
    };

export interface InvigilatorDutyResult {
  teacherId: number;
  employeeId: string;
  teacherName: string;
  department: string;
  roomId: number;
  roomCode: string;
  examDate: string;
  examSlot: string;
}

export interface TeacherDutySummary {
  employeeId: string;
  name: string;
  department: string;
  count: number;
}

export type RosterOutput =
  | {
      ok: true;
      duties: InvigilatorDutyResult[];
      dutiesPerTeacher: TeacherDutySummary[];
      maxMinDiff: number;
      fairnessScore: number;
      zeroDoubleBookings: boolean;
    }
  | {
      ok: false;
      conflicts: ConflictSuggestion[];
    };
