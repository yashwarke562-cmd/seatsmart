import Link from "next/link";
import { Navbar } from "@/components/Navbar";

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main
        id="main-content"
        className="mx-auto flex min-h-[calc(100vh-64px)] max-w-5xl flex-col justify-center px-6 py-12"
      >
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-sm">
          <span className="inline-block rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
            Campus &amp; Industries | Smarter Ecosystems
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight">
            SeatSmart — Exam Seating &amp; Invigilator Planner
          </h1>
          <p className="mt-3 max-w-2xl text-base text-[var(--text-muted)]">
            Replace manual Excel seating sheets with an automated constraint solver: zero
            same-subject neighbours, capacity-safe halls, fair invigilator rosters, and instant
            student seat lookup.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/admin"
              className="rounded-lg bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)]"
            >
              Exam Cell Dashboard
            </Link>
            <Link
              href="/student"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-5 py-3 text-sm font-semibold hover:opacity-90"
            >
              Student Seat Lookup
            </Link>
            <Link
              href="/print"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-sm font-semibold hover:opacity-90"
            >
              Print Center
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
