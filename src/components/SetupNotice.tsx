import { AlertTriangle } from "lucide-react";

interface SetupNoticeProps {
  title: string;
  message: string;
  showSteps?: boolean;
}

/** Friendly full-section error shown instead of a crash page when the data file is unavailable. */
export function SetupNotice({ title, message, showSteps = true }: SetupNoticeProps) {
  return (
    <section
      role="alert"
      className="rounded-2xl border border-[var(--danger)] bg-[var(--surface)] p-6 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]"
          aria-hidden="true"
        />
        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{message}</p>
          {showSteps && (
            <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">
              <li>
                Make sure the project folder is writable (the app saves to <code>data/</code>).
              </li>
              <li>
                Optionally set <code>DATA_FILE</code> in <code>.env</code> to another path.
              </li>
              <li>
                Run <code>npm run doctor</code> to confirm, then restart <code>npm run dev</code>.
              </li>
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
