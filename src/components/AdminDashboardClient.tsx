"use client";

import { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Scale,
  Upload,
  XCircle,
  Trash2
} from "lucide-react";

interface CsvErrorItem {
  row: number;
  field: string;
  message: string;
}

interface ConflictItem {
  examDate: string;
  examSlot: string;
  issue: string;
  details: string;
  suggestedFixes: string[];
}

interface RoomRow {
  id: number;
  roomCode: string;
  building: string;
  rows: number;
  cols: number;
  capacity: number;
}

interface RoomUtil extends RoomRow {
  totalAssigned: number;
  maxPossible: number;
  utilizationPct: number;
}

interface AssignmentRow {
  id: number;
  rollNumber: string;
  studentName: string;
  department: string;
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

interface DashboardPayload {
  counts: {
    students: number;
    rooms: number;
    teachers: number;
    assignments: number;
    duties: number;
  };
  roomUtilization: RoomUtil[];
  dutiesPerTeacher: {
    employeeId: string;
    name: string;
    department: string;
    count: number;
  }[];
  fairnessScore: number;
  maxMinDiff: number;
  checks: {
    capacityRespected: boolean;
    zeroAdjacentSameSubject: boolean;
    allStudentsSeatedOnce: boolean;
    zeroTeacherDoubleBookings: boolean;
  };
  latestRun: {
    status: "SUCCESS" | "INFEASIBLE";
    durationMs: number;
    conflicts: ConflictItem[];
  } | null;
  assignmentsPage: {
    page: number;
    pageSize: number;
    total: number;
    rows: AssignmentRow[];
  };
  rooms: RoomRow[];
  allAssignmentsForGrid: AssignmentRow[];
  auditLogs: {
    id: number;
    actor: string;
    action: string;
    details: string;
    createdAt: string;
  }[];
}

const SUBJECT_BADGE_CLASSES = [
  "bg-blue-100 text-blue-900 border-blue-300",
  "bg-emerald-100 text-emerald-900 border-emerald-300",
  "bg-amber-100 text-amber-900 border-amber-300",
  "bg-purple-100 text-purple-900 border-purple-300",
  "bg-rose-100 text-rose-900 border-rose-300",
  "bg-cyan-100 text-cyan-900 border-cyan-300"
];

function getSubjectBadgeClass(subjectCode: string): string {
  let hash = 0;
  for (let i = 0; i < subjectCode.length; i++) {
    hash = (hash * 31 + subjectCode.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_BADGE_CLASSES[hash % SUBJECT_BADGE_CLASSES.length]!;
}

export function AdminDashboardClient() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [uploadErrors, setUploadErrors] = useState<{
    kind: string;
    message: string;
    rows: CsvErrorItem[];
  } | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<string>("");
  const [selectedRoomCode, setSelectedRoomCode] = useState<string>("");

  const fetchDashboard = useCallback(async (targetPage: number) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/dashboard?page=${targetPage}&pageSize=25`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setLoadError(body.error ?? `Could not load the dashboard (error ${res.status}).`);
        return;
      }
      const json = (await res.json()) as DashboardPayload;
      setData(json);
      if (json.latestRun?.status === "INFEASIBLE" && json.latestRun.conflicts.length > 0) {
        setConflicts(json.latestRun.conflicts);
      } else {
        setConflicts([]);
      }
    } catch {
      setLoadError("Network error while loading the dashboard. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard(page);
  }, [page, fetchDashboard]);

  const availableSlots = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const a of data.allAssignmentsForGrid) {
      set.add(`${a.examDate}::${a.examSlot}`);
    }
    return Array.from(set).sort();
  }, [data]);

  useEffect(() => {
    if (availableSlots.length > 0 && !availableSlots.includes(selectedSlot)) {
      setSelectedSlot(availableSlots[0]!);
    }
    if (data && data.rooms.length > 0 && !data.rooms.some((r) => r.roomCode === selectedRoomCode)) {
      setSelectedRoomCode(data.rooms[0]!.roomCode);
    }
  }, [availableSlots, selectedSlot, data, selectedRoomCode]);

  async function handleSeedDemo() {
    setBusyAction("seed");
    setStatusMessage(null);
    setUploadErrors(null);
    try {
      const res = await fetch("/api/admin/seed", { method: "POST" });
      const json = (await res.json()) as {
        ok?: boolean;
        summary?: {
          studentsSeeded: number;
          roomsSeeded: number;
          teachersSeeded: number;
          fairnessScore: number;
        };
        error?: string;
      };
      if (!res.ok || !json.ok || !json.summary) {
        setStatusMessage(json.error ?? "Failed to seed demo data.");
        return;
      }
      setStatusMessage(
        `Loaded ${json.summary.studentsSeeded} students, ${json.summary.roomsSeeded} rooms, and ${json.summary.teachersSeeded} teachers (Fairness Score: ${json.summary.fairnessScore}/100).`
      );
      setPage(1);
      await fetchDashboard(1);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResetAll() {
    if (
      !window.confirm(
        "Reset ALL data? This permanently deletes every student, room, teacher, seating plan, duty roster and attendance record. Download a backup first if you may need it."
      )
    ) {
      return;
    }
    setBusyAction("reset");
    setStatusMessage(null);
    setUploadErrors(null);
    try {
      const res = await fetch("/api/admin/reset", { method: "POST" });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setStatusMessage(json.error ?? "Failed to reset data.");
        return;
      }
      setConflicts([]);
      setSelectedSlot("");
      setSelectedRoomCode("");
      setStatusMessage("All data has been cleared. You can upload new CSV files or load demo data.");
      setPage(1);
      await fetchDashboard(1);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRegenerate() {
    setBusyAction("solve");
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invigilatorsPerRoom: 1 })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        summary?: {
          assignmentsCreated: number;
          roomsUsed: number;
          fairnessScore: number;
          durationMs: number;
        };
        conflicts?: ConflictItem[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setConflicts(json.conflicts ?? []);
        setStatusMessage(
          json.error ?? "Solver reported feasibility conflicts. Review suggestions below."
        );
        await fetchDashboard(page);
        return;
      }
      setConflicts([]);
      setStatusMessage(
        `Generated ${json.summary?.assignmentsCreated ?? 0} seat assignments across ${json.summary?.roomsUsed ?? 0} rooms in ${json.summary?.durationMs ?? 0}ms (Fairness: ${json.summary?.fairnessScore ?? 0}/100).`
      );
      setPage(1);
      await fetchDashboard(1);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCsvUpload(
    kind: "students" | "rooms" | "teachers",
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setBusyAction(`upload-${kind}`);
    setUploadErrors(null);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      formData.append("kind", kind);
      formData.append("file", file);

      const res = await fetch("/api/admin/upload", { method: "POST", body: formData });
      const json = (await res.json()) as {
        ok?: boolean;
        insertedCount?: number;
        error?: string;
        errors?: CsvErrorItem[];
      };

      if (!res.ok || !json.ok) {
        setUploadErrors({
          kind,
          message: json.error ?? "Upload failed.",
          rows: json.errors ?? []
        });
        return;
      }

      setStatusMessage(
        `Uploaded ${json.insertedCount ?? 0} ${kind} records. Click "Regenerate Seating & Roster" to apply.`
      );
      await fetchDashboard(1);
    } finally {
      setBusyAction(null);
    }
  }

  const activeRoom = data?.rooms.find((r) => r.roomCode === selectedRoomCode) ?? null;
  const activeGridMap = useMemo(() => {
    const map = new Map<string, AssignmentRow>();
    if (!data || !selectedSlot || !selectedRoomCode) return map;
    const [examDate, examSlot] = selectedSlot.split("::");
    for (const a of data.allAssignmentsForGrid) {
      if (a.roomCode === selectedRoomCode && a.examDate === examDate && a.examSlot === examSlot) {
        map.set(`${a.rowIndex},${a.colIndex}`, a);
      }
    }
    return map;
  }, [data, selectedSlot, selectedRoomCode]);

  const totalPages = data
    ? Math.max(1, Math.ceil(data.assignmentsPage.total / data.assignmentsPage.pageSize))
    : 1;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-2xl font-bold">Exam Cell Admin Dashboard</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Upload CSVs or load campus seed data, run the constraint solver, inspect clashes, and
              export room charts, door lists, and seat slips.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-semibold hover:opacity-90 disabled:opacity-60"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              {busyAction === "seed" ? "Loading..." : "Load Demo Campus Data"}
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--danger)] px-4 py-2 text-sm font-semibold text-[var(--danger)] hover:opacity-90 disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {busyAction === "reset" ? "Resetting..." : "Reset All Data"}
            </button>
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${busyAction === "solve" ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {busyAction === "solve" ? "Solving..." : "Regenerate Seating & Roster"}
            </button>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2.5 text-sm font-medium"
          >
            {statusMessage}
          </div>
        )}
      </section>

      {loading && !data && !loadError && (
        <p
          role="status"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]"
        >
          Loading dashboard...
        </p>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[var(--danger)] bg-[var(--surface)] p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="text-[var(--danger)]">{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchDashboard(page)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 font-semibold hover:opacity-90"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI & Clash-Check Banner */}
      {data && (
        <section
          aria-label="Verification status and summary"
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">Students Seated</p>
            <p className="mt-1 text-2xl font-bold">
              {data.counts.assignments} / {data.counts.students}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">Rooms &amp; Duties</p>
            <p className="mt-1 text-2xl font-bold">
              {data.counts.rooms} rooms · {data.counts.duties} duties
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Roster Fairness Score</span>
            </div>
            <p className="mt-1 text-2xl font-bold">
              {data.fairnessScore}/100{" "}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                (max-min diff: {data.maxMinDiff})
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">Last Solve Speed</p>
            <p className="mt-1 text-2xl font-bold">
              {data.latestRun ? `${data.latestRun.durationMs} ms` : "Not run"}
            </p>
          </div>
        </section>
      )}

      {/* Clash-Check Verification Bar (Icon + Text, never color only) */}
      {data && (
        <section
          aria-label="Clash-check verification"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
        >
          <h2 className="text-base font-bold">Automated Clash-Check Status</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Room Capacity Respected",
                ok: data.checks.capacityRespected,
                okText: "Verified: within capacity",
                failText: "Violation: over capacity"
              },
              {
                label: "4-Directional Subject Separation",
                ok: data.checks.zeroAdjacentSameSubject,
                okText: "Verified: 0 adjacent clashes",
                failText: "Violation: adjacent clash found"
              },
              {
                label: "One Seat Per Student",
                ok: data.checks.allStudentsSeatedOnce,
                okText: "Verified: all seated once",
                failText: "Pending or incomplete seating"
              },
              {
                label: "Teacher Double-Booking Check",
                ok: data.checks.zeroTeacherDoubleBookings,
                okText: "Verified: 0 double-bookings",
                failText: "Violation: teacher double-booked"
              }
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3"
              >
                {item.ok ? (
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-[var(--success)]"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <p className="text-xs font-semibold">{item.label}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {item.ok ? item.okText : item.failText}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Conflict Report (Innovation) */}
      {conflicts.length > 0 && (
        <section
          role="alert"
          aria-label="Solver conflict report"
          className="rounded-2xl border-2 border-[var(--danger)] bg-[var(--surface)] p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 text-[var(--danger)]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-lg font-bold">
              Infeasible Schedule — Conflict Report &amp; Suggested Fixes
            </h2>
          </div>
          <div className="mt-4 space-y-4">
            {conflicts.map((c, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4"
              >
                <p className="text-sm font-bold">
                  [{c.examDate} · {c.examSlot}] {c.issue}
                </p>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{c.details}</p>
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide">
                  Suggested Fixes:
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                  {c.suggestedFixes.map((fix, fIdx) => (
                    <li key={fIdx}>{fix}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CSV Upload Section */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-[var(--primary)]" aria-hidden="true" />
          <h2 className="text-lg font-bold">CSV Data Upload (Zod Validated, Max 2 MB)</h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {(
            [
              {
                kind: "students",
                title: "1. Students CSV",
                cols: "rollNumber, name, department, subjectCode, examDate, examSlot"
              },
              {
                kind: "rooms",
                title: "2. Rooms CSV",
                cols: "roomCode, building, rows, cols, capacity"
              },
              {
                kind: "teachers",
                title: "3. Teachers CSV",
                cols: "employeeId, name, department, email, availableSlots, maxDuties"
              }
            ] as const
          ).map((cfg) => (
            <div
              key={cfg.kind}
              className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4"
            >
              <div>
                <h3 className="text-sm font-bold">{cfg.title}</h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">Columns: {cfg.cols}</p>
              </div>
              <div className="mt-3 flex flex-col gap-2">
                <label
                  htmlFor={`upload-${cfg.kind}`}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyAction === `upload-${cfg.kind}` ? "Uploading..." : "Choose CSV"}</span>
                </label>
                <input
                  id={`upload-${cfg.kind}`}
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => handleCsvUpload(cfg.kind, e)}
                />
                <a
                  href={`/api/admin/template?kind=${cfg.kind}`}
                  className="text-center text-xs font-medium text-[var(--primary)] underline"
                >
                  Download sample {cfg.kind}.csv
                </a>
              </div>
            </div>
          ))}
        </div>

        {uploadErrors && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[var(--danger)] bg-[var(--surface-muted)] p-4 text-sm"
          >
            <p className="font-bold text-[var(--danger)]">
              {uploadErrors.kind.toUpperCase()} CSV Validation Failed: {uploadErrors.message}
            </p>
            {uploadErrors.rows.length > 0 && (
              <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-xs">
                {uploadErrors.rows.map((err, idx) => (
                  <li key={idx}>
                    Row {err.row} ({err.field}): {err.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Exports & Printable Views */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <h2 className="text-lg font-bold">Exports &amp; Printable Documents</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <a
            href="/api/admin/export?type=room-charts"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Room Charts CSV
          </a>
          <a
            href="/api/admin/export?type=door-lists"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Door Lists CSV
          </a>
          <a
            href="/api/admin/export?type=roster"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Invigilator Roster CSV
          </a>
          <Link
            href="/print"
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Printable Room Charts, Door Lists &amp; Seat Slips (PDF/HTML)
          </Link>
        </div>
      </section>

      {/* Room Utilization + Visual Room Grid */}
      {data && (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
            <h2 className="text-lg font-bold">Room Utilization</h2>
            <div className="mt-4 space-y-3">
              {data.roomUtilization.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No rooms uploaded yet.</p>
              ) : (
                data.roomUtilization.map((room) => (
                  <div key={room.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span>
                        {room.roomCode} ({room.building}) · {room.rows}×{room.cols} (cap{" "}
                        {room.capacity})
                      </span>
                      <span>
                        {room.totalAssigned}/{room.maxPossible} ({room.utilizationPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        className="h-full rounded-full bg-[var(--primary)]"
                        style={{ width: `${Math.min(100, room.utilizationPct)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
            <h2 className="text-lg font-bold">Invigilator Duties per Teacher</h2>
            <div className="mt-3 max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 pr-2">ID</th>
                    <th className="py-2 pr-2">Name</th>
                    <th className="py-2 pr-2">Dept</th>
                    <th className="py-2 text-right">Duties</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.dutiesPerTeacher.map((t) => (
                    <tr key={t.employeeId}>
                      <td className="py-2 pr-2 font-mono">{t.employeeId}</td>
                      <td className="py-2 pr-2 font-medium">{t.name}</td>
                      <td className="py-2 pr-2">{t.department}</td>
                      <td className="py-2 text-right font-bold">{t.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Interactive 2D Room Grid Viewer */}
      {data && activeRoom && availableSlots.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-lg font-bold">2D Room Seating Grid Preview</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Verify visually that no 4-directional neighbours share the same subject code.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div>
                <label htmlFor="grid-slot-select" className="block text-xs font-medium">
                  Exam Slot
                </label>
                <select
                  id="grid-slot-select"
                  value={selectedSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                  className="mt-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs"
                >
                  {availableSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot.replace("::", " · ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="grid-room-select" className="block text-xs font-medium">
                  Room
                </label>
                <select
                  id="grid-room-select"
                  value={selectedRoomCode}
                  onChange={(e) => setSelectedRoomCode(e.target.value)}
                  className="mt-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs"
                >
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.roomCode}>
                      {r.roomCode} ({r.rows}×{r.cols})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <div
              className="inline-grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${activeRoom.cols}, minmax(92px, 1fr))`
              }}
            >
              {Array.from({ length: activeRoom.rows }).map((_, r) =>
                Array.from({ length: activeRoom.cols }).map((__, c) => {
                  const seat = activeGridMap.get(`${r},${c}`);
                  return (
                    <div
                      key={`${r}-${c}`}
                      className={`rounded-lg border p-2 text-center text-[11px] ${
                        seat
                          ? getSubjectBadgeClass(seat.subjectCode)
                          : "border-dashed border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]"
                      }`}
                    >
                      <div className="font-mono text-[10px] opacity-75">
                        R{r + 1}-C{c + 1}
                      </div>
                      {seat ? (
                        <>
                          <div className="font-bold">{seat.subjectCode}</div>
                          <div className="truncate font-mono text-[10px]">{seat.rollNumber}</div>
                        </>
                      ) : (
                        <div className="py-1 text-[10px]">Empty</div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* Paginated Assignments Table */}
      {data && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">
              Seat Assignments ({data.assignmentsPage.total} total)
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--border)] px-3 py-1 font-semibold disabled:opacity-50"
              >
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-[var(--border)] px-3 py-1 font-semibold disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 pr-3">Roll No</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Date &amp; Slot</th>
                  <th className="py-2 pr-3">Room</th>
                  <th className="py-2">Seat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.assignmentsPage.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[var(--text-muted)]">
                      No seat assignments yet. Load Demo Campus Data or upload CSVs and click
                      Regenerate.
                    </td>
                  </tr>
                ) : (
                  data.assignmentsPage.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 font-mono font-semibold">{row.rollNumber}</td>
                      <td className="py-2 pr-3">{row.studentName}</td>
                      <td className="py-2 pr-3 font-semibold">{row.subjectCode}</td>
                      <td className="py-2 pr-3">
                        {row.examDate} ({row.examSlot})
                      </td>
                      <td className="py-2 pr-3">{row.roomCode}</td>
                      <td className="py-2 font-mono">{row.seatLabel}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Audit Log Panel */}
      {data && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
          <h2 className="text-lg font-bold">Audit Log (Recent 20 Events)</h2>
          <div className="mt-3 max-h-56 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-[var(--text-muted)]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono">{log.actor}</td>
                    <td className="py-2 pr-3 font-semibold">{log.action}</td>
                    <td className="py-2">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
