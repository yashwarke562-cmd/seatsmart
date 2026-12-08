# SeatSmart — Exam Seating & Invigilator Planner

**Vertical:** Campus & Industries | Build Smarter Ecosystems  
**Live App:** `[LIVE_LINK_PLACEHOLDER]`  
**Demo Video / Screenshots:** See [Screenshots](#screenshots) below.

---

## Problem -> Solution -> Impact

- **Problem:** University exam cells build seating charts and invigilation rosters manually in Excel. A single 200-to-5,000-student exam cycle takes hours of spreadsheet copy-pasting and routinely produces over-capacity halls, adjacent students taking the same paper, double-booked faculty, and long queues outside exam halls because students cannot find their seats.
- **Solution:** **SeatSmart** replaces manual spreadsheets with a constraint-based seating solver (`O(N log S + R·C)`), a fair invigilator duty allocator, Zod-validated CSV ingestion, clash-check verification, one-click CSV/PDF exports (room charts, door lists, QR seat slips), and a privacy-safe student seat lookup (roll number + registered name).
- **Impact (Measurable):**
  - **Speed:** Allocates **5,000 students in ~26 ms** (compared to hours in manual Excel).
  - **Correctness:** Enforces **0 same-subject 4-directional neighbours**, **0 over-capacity rooms**, and **0 teacher double-bookings**, verified by an automated post-solve checker.
  - **Fairness:** Balances invigilation duties to **`max - min <= 1`** wherever feasible, quantified via a **0–100 Fairness Score** (`95/100` on benchmark workloads).
  - **Transparency:** Provides students a **"Why this seat?"** explanation and QR-verified printable seat slip, while giving admins an actionable **Conflict Report** when inputs are infeasible.

---

## Approach & Solver Complexity

### Seating Solver (`src/lib/solver/seating.ts`)
1. **Session Grouping:** Students are grouped by `(examDate, examSlot)`.
2. **Feasibility Pre-Check (Conflict Report):**
   - Verifies total students $\le$ total usable room capacity.
   - Computes the exact maximum independent set bound of every room's 2D grid (`sum(max(evenParitySeats, oddParitySeats))`). If any single subject exceeds that bound, the solver immediately halts and returns a **Conflict Report** with the exact deficit and concrete suggested fixes.
3. **Pass 1 — Max-Remaining-Subject Greedy (`O(N log S)`):**
   - Fills seats room-by-room in row-major order using a binary max-heap of remaining subject counts, always picking the largest remaining subject that differs from both the top `(r - 1, c)` and left `(r, c - 1)` neighbours.
4. **Pass 2 — Bipartite Parity + Local Swap Repair (Fallback):**
   - If Pass 1 ever hits a dead end on an uneven subject distribution, seats are split by checkerboard parity `(r + c) % 2` and repaired via $O(1)$ local neighbor-safe swaps.
5. **Post-Solve Verifier (`O(N)`):**
   - Re-checks all 3 hard invariants (capacity respected, 0 four-directional clashes, every student seated exactly once) before saving anything.

### Benchmark Results (`npm run benchmark`)
Measured on Node.js with `tsx scripts/benchmark.ts`:
- **1,000 students (8 rooms):** seating `14.27 ms`, roster `1.41 ms`, total `15.69 ms` (valid: `true`, fairness: `95/100`)
- **5,000 students (39 rooms):** seating `26.20 ms`, roster `1.79 ms`, total `27.99 ms` (valid: `true`, fairness: `95/100`)
- **10,000 students (77 rooms):** seating `43.19 ms`, roster `2.19 ms`, total `45.37 ms` (valid: `true`, fairness: `96/100`)

### Invigilator Roster (`src/lib/solver/roster.ts`)
- Processes exam slots from tightest teacher slack to loosest.
- Assigns each occupied room to an eligible teacher not already booked in that `(examDate, examSlot)` with the **fewest total duties assigned so far**, achieving `max - min <= 1` when feasible.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript (`strict: true`)
- **Styling:** Tailwind CSS v4 + Light / Dark / High-Contrast accessible themes
- **Storage:** No database. A single atomic JSON file (`data/seatsmart.json`) managed by `src/lib/store`
- **Validation:** Zod (no login or accounts: the app is fully open by design)
- **Testing & Quality:** Vitest + V8 Coverage, ESLint, Prettier
- **Utilities:** `lucide-react` icons, `qrcode` for seat-slip QR codes

---

## Project Structure

```text
src/
  app/
    admin/page.tsx           # Exam Cell Admin portal
    print/page.tsx           # Printable Room Charts, Door Lists, QR Seat Slips
    student/page.tsx         # Public seat lookup (roll number + name) & "Why this seat?" slip
    api/
      health/route.ts        # Health check
      admin/{upload,solve,seed,dashboard,export,template}/route.ts
      lookup/route.ts        # Public, rate-limited lookup (roll number + name must match)
  components/                # Accessible UI components (Navbar, ThemeToggle, Grids, Slips)
  lib/
    store/                   # JSON-file storage: atomic writes, write queue, rollback on error
      seed-data.ts           # Deterministic 200-student, 6-room, 10-teacher campus dataset
      seed.ts                # One-command CLI & API seeder
    security/                # Per-IP rate limiter + request guards (read-only mode)
    csv/                     # RFC-4180 parser, Zod row schemas, formula-safe CSV exporter
    lookup/                  # Roll number validation & RBAC policy
    solver/                  # Pure TypeScript seating solver & invigilator roster (no UI/DB imports)
  tests/                     # Vitest unit & API integration tests
scripts/
  benchmark.ts               # 1k / 5k / 10k solver & roster benchmark
  smoke-test.ts              # Live URL end-to-end verification script
```

---

## Setup & Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start the dev server (no database or `.env` needed):**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Data is saved automatically to `data/seatsmart.json`.
3. **Optional:** load demo data from the command line with `npm run seed`, or click **Load Demo Campus Data** on `/admin`.

### Using the Demo (no login)
- Open `/admin` for the Exam Cell dashboard (CSV uploads, solve, exports, audit log) and `/print` for printable charts.
- Click **Load Demo Campus Data**, then open `/student` and look up roll number `CS2026-001` with name `Aarav Sharma`.

### Where is my data?
Everything lives in one JSON file. Back it up by copying it; reset with `npm run reset-data`. Change the location with `DATA_FILE` in `.env`.
Writes are atomic (temp file + rename) and queued, so a crash never leaves a half-written file.

### Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| "The data file could not be read or written" | Folder is read-only, or the JSON file is corrupted | Set `DATA_FILE` to a writable path, or run `npm run reset-data` |
| Data disappears on Vercel | Serverless disks are temporary | Use a VPS/Docker with a volume, or see DEPLOY.md |

Run `npm run doctor` for a plain-language setup check.

---

## Running Tests & Benchmarks

```bash
npm test              # Run all Vitest unit and API tests
npm run test:coverage # Run tests with V8 coverage on src/lib
npm run typecheck     # Strict TypeScript check
npm run lint          # ESLint check
npm run benchmark     # 1,000 / 5,000 / 10,000 student performance benchmark
npm run smoke         # Live deployment smoke test (pass URL as arg or NEXT_PUBLIC_APP_URL)
```

---

## Security Practices

This build has **no login page or user accounts** (competition rule), so protection is layered differently:

- **Privacy-safe lookup:** `/api/lookup` needs the roll number **and** the registered full name to match. A wrong name and an unknown roll number return the identical generic `404`, so nobody can discover which roll numbers exist. Only the matching student's own slip is returned.
- **Rate limiting:** Per-IP limits on lookup (20/min, slows roll-number guessing) and on every data-changing endpoint (20/min); reads on admin endpoints are limited to 120/min.
- **`READ_ONLY_MODE`:** Set `READ_ONLY_MODE=true` to make upload, solve and seed return `403`. Turn it on after loading demo data so the public link cannot be wiped by a stranger.
- **Input Validation:** CSV uploads, and lookup queries are validated with Zod.
- **CSV Injection & File Limits:** Uploads enforce `.csv` extension, MIME whitelist, and 2 MB cap; CSV exports neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters.
- **Security Headers:** `next.config.ts` sets CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `HSTS`, and `Referrer-Policy`.

---

## Assumptions & Limitations

- **Assumptions:**
  - Each room has a rectangular `rows x cols` desk layout where `capacity <= rows * cols` and seats are filled row-major up to `capacity`.
  - Exam sessions are uniquely identified by `(examDate, examSlot)`.
  - Every student takes at most one exam per `(examDate, examSlot)`.
- **Limitations:**
  - The JSON store suits a single server (one Node process) and thousands of students. It is not for multi-server deployments or serverless hosts with temporary disks.
  - Rate limiting uses an in-memory per-instance bucket map (sufficient for single-node/demo traffic; for multi-region high traffic, swap `checkRateLimit` to Redis/Upstash).
  - There are no accounts or roles. The admin dashboard and exports are open to anyone with the link, so a public deployment should enable `READ_ONLY_MODE` once data is loaded. Production use would need real authentication (e.g. SSO).
  - Printable PDF generation leverages the browser's native print-to-PDF engine with `@media print` stylesheets for zero server-side headless-Chrome overhead on Vercel.

---

## Screenshots

- `[Screenshot Placeholder 1: Admin Dashboard — Clash-Check Banner, Fairness Score & 2D Room Grid]`
- `[Screenshot Placeholder 2: Conflict Report with Suggested Fixes]`
- `[Screenshot Placeholder 3: Student Seat Slip with QR Code & "Why This Seat?" Explanation]`

## SeatSmart 2.0 additions (login-free, database-free)

New JSON/CSV-only endpoints under `src/app/api/admin/`:

- `GET /api/admin/backup` downloads `seatsmart-backup.json`; `POST /api/admin/backup` restores it. A restore is refused (HTTP 422) if the seating plan fails verification (duplicate seats or students, out-of-room seats, over capacity, adjacent same-subject students).
- `POST /api/admin/attendance` with `{ "token": "SS1|<studentId>|<date>|<slot>" }` marks a student present after checking the token against saved seat assignments; duplicates are rejected (409). `GET /api/admin/attendance` downloads `attendance.csv` (Present/Absent per assignment). The QR token comes from `buildQrToken()` in `src/lib/attendance/service.ts`.
- `GET /api/admin/assistant` returns analytics (room utilization, subject distribution, duty distribution, attendance, conflicts); `?q=...` answers questions with a local rule-based assistant. No API key or internet needed.

Tests for these are in `src/tests/upgrade.test.ts`. The `/insights` page (linked as "Analytics" in the navbar) shows these: stat cards, bar charts, seating check, attendance entry, assistant and backup/restore.

Storage note: on Vercel/Lambda the JSON file lives in a temporary folder and can reset, so download a backup before and after a demo.

**Reset:** the admin dashboard has a red "Reset All Data" button (with a confirmation prompt) that calls `POST /api/admin/reset` and clears all students, rooms, teachers, plans, duties and attendance. Download a backup first from the Analytics page.
