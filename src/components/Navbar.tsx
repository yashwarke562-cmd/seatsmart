"use client";

import Link from "next/link";
import { Grid3X3 } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

export function Navbar() {
  return (
    <header className="no-print border-b border-[var(--border)] bg-[var(--surface)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:py-2 focus:text-[var(--primary-text)]"
      >
        Skip to main content
      </a>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
            <Grid3X3 className="h-5 w-5 text-[var(--primary)]" aria-hidden="true" />
            <span>SeatSmart</span>
          </Link>
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-4 text-sm font-medium"
          >
            <Link href="/admin" className="hover:text-[var(--primary)]">
              Dashboard
            </Link>
            <Link href="/insights" className="hover:text-[var(--primary)]">
              Analytics
            </Link>
            <Link href="/print" className="hover:text-[var(--primary)]">
              Print Center
            </Link>
            <Link href="/student" className="hover:text-[var(--primary)]">
              Seat Lookup
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
