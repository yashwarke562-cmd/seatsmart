"use client";

import { useEffect, useState } from "react";
import { Contrast, Moon, Sun } from "lucide-react";

type ThemeMode = "light" | "dark" | "contrast";

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    const saved = window.localStorage.getItem("seatsmart_theme") as ThemeMode | null;
    if (saved === "dark" || saved === "contrast" || saved === "light") {
      setTheme(saved);
      applyTheme(saved);
    }
  }, []);

  function applyTheme(mode: ThemeMode) {
    const root = document.documentElement;
    root.classList.remove("theme-dark", "theme-contrast");
    if (mode === "dark") root.classList.add("theme-dark");
    if (mode === "contrast") root.classList.add("theme-contrast");
  }

  function cycleTheme(nextMode: ThemeMode) {
    setTheme(nextMode);
    applyTheme(nextMode);
    window.localStorage.setItem("seatsmart_theme", nextMode);
  }

  return (
    <div
      className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-1"
      role="group"
      aria-label="Display theme"
    >
      <button
        type="button"
        onClick={() => cycleTheme("light")}
        aria-pressed={theme === "light"}
        aria-label="Light theme"
        className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
          theme === "light"
            ? "bg-[var(--primary)] text-[var(--primary-text)]"
            : "text-[var(--text)] hover:opacity-80"
        }`}
      >
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Light</span>
      </button>
      <button
        type="button"
        onClick={() => cycleTheme("dark")}
        aria-pressed={theme === "dark"}
        aria-label="Dark theme"
        className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
          theme === "dark"
            ? "bg-[var(--primary)] text-[var(--primary-text)]"
            : "text-[var(--text)] hover:opacity-80"
        }`}
      >
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Dark</span>
      </button>
      <button
        type="button"
        onClick={() => cycleTheme("contrast")}
        aria-pressed={theme === "contrast"}
        aria-label="High contrast theme"
        className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
          theme === "contrast"
            ? "bg-[var(--primary)] text-[var(--primary-text)]"
            : "text-[var(--text)] hover:opacity-80"
        }`}
      >
        <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">High Contrast</span>
      </button>
    </div>
  );
}
