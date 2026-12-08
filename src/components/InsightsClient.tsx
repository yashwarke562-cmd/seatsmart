"use client";

import { useCallback, useEffect, useState } from "react";
import type { computeAnalytics } from "@/lib/analytics/summary";

type Analytics = ReturnType<typeof computeAnalytics>;
const card = "rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4";
const btn =
  "rounded-md bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]";
const input = "w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm";

function Bars({ title, rows }: { title: string; rows: { label: string; value: number; max: number }[] }) {
  return (
    <section className={card} aria-label={title}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No data yet. Import data and generate a plan first.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.label} className="text-sm">
              <div className="flex justify-between">
                <span>{r.label}</span>
                <span className="text-[var(--text-muted)]">{r.value}</span>
              </div>
              <div className="h-2 rounded bg-[var(--surface-muted)]">
                <div className="h-2 rounded bg-[var(--primary)]" style={{ width: `${r.max ? Math.min(100, (r.value / r.max) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function InsightsClient() {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/assistant");
    const json = await res.json();
    if (!res.ok) setError(json.error ?? "Could not load analytics.");
    else setData(json.analytics);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function ask() {
    const res = await fetch(`/api/admin/assistant?q=${encodeURIComponent(question)}`);
    setAnswer((await res.json()).answer ?? "Could not answer.");
  }
  async function mark() {
    const res = await fetch("/api/admin/attendance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const json = await res.json();
    setStatus(res.ok ? `Marked present: ${json.record.studentName} (${json.record.rollNumber})` : json.error);
    if (res.ok) {
      setToken("");
      void load();
    }
  }
  async function restore(file: File | undefined) {
    if (!file || !window.confirm("Restoring replaces all current data. Continue?")) return;
    let body: unknown;
    try {
      body = JSON.parse(await file.text());
    } catch {
      setStatus("That file is not valid JSON.");
      return;
    }
    const res = await fetch("/api/admin/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json();
    setStatus(res.ok ? "Backup restored." : `${json.error} ${(json.problems ?? []).join("; ")}`);
    if (res.ok) void load();
  }

  if (error) return <p role="alert" className="text-[var(--danger)]">{error}</p>;
  if (!data) return <p aria-busy="true">Loading analytics…</p>;

  const used = data.rooms.reduce((n, r) => n + r.peakOccupied, 0);
  const stats = [
    ["Students", data.students],
    ["Teachers", data.teachers],
    ["Rooms", data.rooms.length],
    ["Total seats", data.totalSeats],
    ["Peak seats used", used],
    ["Invigilator duties", data.invigilatorAssignments]
  ] as const;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Analytics & Attendance</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-xs text-[var(--text-muted)]">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Bars title="Room utilization (%)" rows={data.rooms.map((r) => ({ label: `${r.roomCode} (${r.peakOccupied}/${r.capacity})`, value: r.utilizationPct, max: 100 }))} />
        <Bars title="Students per subject" rows={data.subjectDistribution.map((s) => ({ label: s.subjectCode, value: s.students, max: Math.max(...data.subjectDistribution.map((x) => x.students)) }))} />
        <Bars title="Invigilator duties per teacher" rows={data.dutyDistribution.map((d) => ({ label: d.teacher, value: d.count, max: Math.max(...data.dutyDistribution.map((x) => x.count)) }))} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="mb-2 font-semibold">Seating check</h2>
          {data.conflicts.length === 0 ? (
            <p className="text-sm text-[var(--success)]">No seating conflicts found.</p>
          ) : (
            <ul className="list-disc pl-5 text-sm text-[var(--danger)]">{data.conflicts.slice(0, 8).map((c) => <li key={c}>{c}</li>)}</ul>
          )}
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Attendance: {data.attendance.present} present / {data.attendance.absent} not marked</h2>
          <label htmlFor="qr" className="text-sm">Scanned QR text</label>
          <div className="mt-1 flex gap-2">
            <input id="qr" className={input} value={token} onChange={(e) => setToken(e.target.value)} placeholder="SS1|12|2026-12-10|AM" />
            <button className={btn} onClick={mark} disabled={!token}>Mark</button>
          </div>
          <a className="mt-2 inline-block text-sm underline" href="/api/admin/attendance">Download attendance CSV</a>
        </section>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="mb-2 font-semibold">Ask the exam assistant</h2>
          <div className="flex gap-2">
            <input aria-label="Question" className={input} value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void ask()} placeholder="Which rooms have vacant seats?" />
            <button className={btn} onClick={ask}>Ask</button>
          </div>
          {answer && <p className="mt-2 text-sm" role="status">{answer}</p>}
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Backup & restore</h2>
          <a className={`${btn} inline-block`} href="/api/admin/backup">Download backup</a>
          <label className="mt-3 block text-sm">Restore from file
            <input type="file" accept="application/json" className={`${input} mt-1`} onChange={(e) => void restore(e.target.files?.[0])} />
          </label>
        </section>
      </div>
      {status && <p role="status" className="text-sm">{status}</p>}
    </div>
  );
}
