import type {
  InvigilatorDutyResult,
  SeatAssignmentResult,
  SolverRoom,
  SolverStudent,
  SolverTeacher
} from "@/lib/solver/types";

export type StudentRecord = SolverStudent & { createdAt: string };
export type RoomRecord = SolverRoom;
export type TeacherRecord = SolverTeacher & { email: string };
export type SeatAssignmentRecord = SeatAssignmentResult & { id: number };
export type DutyRecord = InvigilatorDutyResult & { id: number };

export interface SolveRunRecord {
  id: number;
  status: "SUCCESS" | "INFEASIBLE";
  totalStudents: number;
  totalRoomsUsed: number;
  fairnessScore: number;
  maxMinDiff: number;
  durationMs: number;
  conflictReportJson: string | null;
  createdAt: string;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  rollNumber: string;
  studentName: string;
  roomCode: string;
  seatLabel: string;
  subjectCode: string;
  examDate: string;
  examSlot: string;
  markedAt: string;
}

export interface AuditLogRecord {
  id: number;
  actor: string;
  action: string;
  details: string;
  createdAt: string;
}

/** Everything the app persists. Stored as one JSON document (no database server needed). */
export interface StoreData {
  version: 1;
  nextId: number;
  students: StudentRecord[];
  rooms: RoomRecord[];
  teachers: TeacherRecord[];
  seatAssignments: SeatAssignmentRecord[];
  invigilationDuties: DutyRecord[];
  solveRuns: SolveRunRecord[];
  auditLogs: AuditLogRecord[];
  attendance: AttendanceRecord[];
}
