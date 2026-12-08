"use client";

import { useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { QrCodeSvg } from "./QrCodeSvg";

interface PrintAssignment {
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

interface PrintRoom {
  id: number;
  roomCode: string;
  building: string;
  rows: number;
  cols: number;
  capacity: number;
}

interface PrintDuty {
  roomCode: string;
  examDate: string;
  examSlot: string;
  teacherName: string;
  employeeId: string;
}

interface PrintCenterClientProps {
  rooms: PrintRoom[];
  assignments: PrintAssignment[];
  duties: PrintDuty[];
}

type PrintMode = "room-charts" | "door-lists" | "seat-slips";

export function PrintCenterClient({ rooms, assignments, duties }: PrintCenterClientProps) {
  const [mode, setMode] = useState<PrintMode>("room-charts");

  const groups = useMemo(() => {
    const map = new Map<
      string,
      { examDate: string; examSlot: string; roomCode: string; items: PrintAssignment[] }
    >();
    for (const a of assignments) {
      const key = `${a.examDate}::${a.examSlot}::${a.roomCode}`;
      let entry = map.get(key);
      if (!entry) {
        entry = { examDate: a.examDate, examSlot: a.examSlot, roomCode: a.roomCode, items: [] };
        map.set(key, entry);
      }
      entry.items.push(a);
    }
    return Array.from(map.values()).sort((a, b) =>
      `${a.examDate} ${a.examSlot} ${a.roomCode}`.localeCompare(
        `${b.examDate} ${b.examSlot} ${b.roomCode}`
      )
    );
  }, [assignments]);

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.roomCode, r])), [rooms]);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <h1 className="text-xl font-bold">Printable Exam Documents</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Switch between Room Charts, Door Lists, and Individual Seat Slips, then print or save as
            PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "room-charts", label: "Room Charts" },
              { id: "door-lists", label: "Door Lists" },
              { id: "seat-slips", label: "Seat Slips (with QR)" }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                mode === tab.id
                  ? "bg-[var(--primary)] text-[var(--primary-text)]"
                  : "border border-[var(--border)] bg-[var(--surface-muted)]"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-text)]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {assignments.length === 0 ? (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm">
          No seat assignments generated yet. Run the solver on the Admin Dashboard first.
        </p>
      ) : mode === "room-charts" ? (
        groups.map((g) => {
          const room = roomMap.get(g.roomCode);
          if (!room) return null;
          const posMap = new Map(g.items.map((i) => [`${i.rowIndex},${i.colIndex}`, i]));
          const roomDuties = duties.filter(
            (d) =>
              d.roomCode === g.roomCode && d.examDate === g.examDate && d.examSlot === g.examSlot
          );
          return (
            <section
              key={`${g.examDate}-${g.examSlot}-${g.roomCode}`}
              className="print-page-break rounded-xl border border-[var(--border)] bg-white p-6 text-slate-900"
            >
              <div className="flex items-baseline justify-between border-b border-slate-300 pb-2">
                <h2 className="text-lg font-bold">
                  Room Chart: {g.roomCode} ({room.building})
                </h2>
                <span className="text-xs font-semibold">
                  {g.examDate} · {g.examSlot} · {g.items.length}/{room.capacity} seated
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Invigilator(s):{" "}
                {roomDuties.map((d) => `${d.teacherName} (${d.employeeId})`).join(", ") || "TBD"}
              </p>

              <div
                className="mt-4 grid gap-2"
                style={{ gridTemplateColumns: `repeat(${room.cols}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: room.rows }).map((_, r) =>
                  Array.from({ length: room.cols }).map((__, c) => {
                    const seat = posMap.get(`${r},${c}`);
                    return (
                      <div
                        key={`${r}-${c}`}
                        className="rounded border border-slate-300 p-1.5 text-center text-[10px]"
                      >
                        <div className="font-mono text-slate-500">
                          R{r + 1}-C{c + 1}
                        </div>
                        {seat ? (
                          <>
                            <div className="font-bold">{seat.subjectCode}</div>
                            <div className="font-mono">{seat.rollNumber}</div>
                          </>
                        ) : (
                          <div className="text-slate-400">Empty</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })
      ) : mode === "door-lists" ? (
        groups.map((g) => {
          const sorted = [...g.items].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
          return (
            <section
              key={`${g.examDate}-${g.examSlot}-${g.roomCode}`}
              className="print-page-break rounded-xl border border-[var(--border)] bg-white p-6 text-slate-900"
            >
              <div className="flex items-baseline justify-between border-b border-slate-300 pb-2">
                <h2 className="text-lg font-bold">Door List: {g.roomCode}</h2>
                <span className="text-xs font-semibold">
                  {g.examDate} · {g.examSlot}
                </span>
              </div>
              <table className="mt-3 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300">
                    <th className="py-1.5 pr-3">Roll Number</th>
                    <th className="py-1.5 pr-3">Student Name</th>
                    <th className="py-1.5 pr-3">Subject</th>
                    <th className="py-1.5">Seat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sorted.map((s) => (
                    <tr key={s.id}>
                      <td className="py-1.5 pr-3 font-mono font-semibold">{s.rollNumber}</td>
                      <td className="py-1.5 pr-3">{s.studentName}</td>
                      <td className="py-1.5 pr-3">{s.subjectCode}</td>
                      <td className="py-1.5 font-mono font-bold">{s.seatLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((s) => (
            <article
              key={s.id}
              className="break-inside-avoid rounded-xl border border-slate-300 bg-white p-4 text-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs">
                  <div className="font-bold text-sm">
                    {s.studentName} ({s.rollNumber})
                  </div>
                  <div className="text-slate-600">
                    Subject: <strong>{s.subjectCode}</strong> · {s.department}
                  </div>
                  <div className="mt-2">
                    <strong>Date:</strong> {s.examDate} · <strong>Slot:</strong> {s.examSlot}
                  </div>
                  <div>
                    <strong>Room:</strong> {s.roomCode} ({s.building}) · <strong>Seat:</strong>{" "}
                    <span className="font-mono font-bold">{s.seatLabel}</span>
                  </div>
                </div>
                <QrCodeSvg
                  size={76}
                  value={JSON.stringify({
                    roll: s.rollNumber,
                    exam: `${s.examDate} ${s.examSlot}`,
                    room: s.roomCode,
                    seat: s.seatLabel
                  })}
                  label={`QR code for ${s.rollNumber}`}
                />
              </div>
              <p className="mt-2 border-t border-slate-200 pt-1.5 text-[10px] text-slate-600">
                <strong>Why this seat?</strong> {s.reason}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
