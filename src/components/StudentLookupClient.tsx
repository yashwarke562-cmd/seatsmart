"use client";

import { FormEvent, useState } from "react";
import { AlertCircle, HelpCircle, Printer, Search } from "lucide-react";
import { QrCodeSvg } from "./QrCodeSvg";

interface LookupAssignment {
  rollNumber: string;
  studentName: string;
  department: string;
  subjectCode: string;
  examDate: string;
  examSlot: string;
  roomCode: string;
  building: string;
  seatLabel: string;
  rowIndex: number;
  colIndex: number;
  reason: string;
}

export function StudentLookupClient() {
  const [rollNumber, setRollNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [assignments, setAssignments] = useState<LookupAssignment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function performLookup(roll: string, name: string) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ rollNumber: roll.trim(), name: name.trim() });
      const res = await fetch(`/api/lookup?${qs.toString()}`);
      const data = (await res.json()) as {
        assignments?: LookupAssignment[];
        error?: string;
      };
      if (!res.ok || !data.assignments) {
        setAssignments([]);
        setError(data.error ?? "No seat assignment found for the provided details.");
        return;
      }
      setAssignments(data.assignments);
    } catch {
      setAssignments([]);
      setError("Network error while looking up seat.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!rollNumber.trim() || !fullName.trim()) {
      setError("Enter both your roll number and your full name.");
      return;
    }
    void performLookup(rollNumber, fullName);
  }

  return (
    <div className="space-y-6">
      <section className="no-print rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Student Seat Lookup</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Enter your roll number and registered full name to see your exam seat. Both must match so
          other students&apos; details stay private.
        </p>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="roll-lookup-input" className="block text-sm font-medium">
              Roll Number
            </label>
            <input
              id="roll-lookup-input"
              type="text"
              required
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g. CS2026-001"
              autoComplete="off"
              maxLength={32}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1">
            <label htmlFor="name-lookup-input" className="block text-sm font-medium">
              Full Name
            </label>
            <input
              id="name-lookup-input"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              autoComplete="off"
              maxLength={80}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-5 py-2 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {loading ? "Searching..." : "Find My Seat"}
          </button>
          {assignments.length > 0 && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-2 text-sm font-semibold hover:opacity-90"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print Slip
            </button>
          )}
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--danger)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {assignments.map((item) => (
        <article
          key={`${item.rollNumber}-${item.examDate}-${item.examSlot}`}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <span className="inline-block rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--primary)]">
                Official Seat Slip
              </span>
              <h2 className="mt-2 text-xl font-bold">
                {item.studentName} ({item.rollNumber})
              </h2>
              <p className="text-sm text-[var(--text-muted)]">
                Department: {item.department} · Subject: <strong>{item.subjectCode}</strong>
              </p>

              <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                  <dt className="text-xs text-[var(--text-muted)]">Exam Date</dt>
                  <dd className="mt-0.5 font-semibold">{item.examDate}</dd>
                </div>
                <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                  <dt className="text-xs text-[var(--text-muted)]">Time Slot</dt>
                  <dd className="mt-0.5 font-semibold">{item.examSlot}</dd>
                </div>
                <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                  <dt className="text-xs text-[var(--text-muted)]">Room / Building</dt>
                  <dd className="mt-0.5 font-semibold">
                    {item.roomCode} ({item.building})
                  </dd>
                </div>
                <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                  <dt className="text-xs text-[var(--text-muted)]">Seat Number</dt>
                  <dd className="mt-0.5 text-lg font-bold text-[var(--primary)]">
                    {item.seatLabel}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="shrink-0">
              <QrCodeSvg
                value={JSON.stringify({
                  roll: item.rollNumber,
                  exam: `${item.examDate} ${item.examSlot}`,
                  subject: item.subjectCode,
                  room: item.roomCode,
                  seat: item.seatLabel
                })}
                label={`Seat verification QR code for ${item.rollNumber}`}
              />
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs">
            <HelpCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]"
              aria-hidden="true"
            />
            <div>
              <strong className="font-semibold">Why this seat? </strong>
              <span>{item.reason}</span>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
