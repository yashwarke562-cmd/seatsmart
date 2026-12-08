/**
 * Live deployment smoke test for SeatSmart.
 * Verifies: health -> CSV upload -> solver -> name+roll lookup -> wrong-name privacy block -> demo reseed.
 * Note: this REPLACES data in the target data store, then restores the demo dataset. Do not run it
 * against a deployment holding real exam data. It cannot run when READ_ONLY_MODE=true.
 * Usage: npx tsx scripts/smoke-test.ts https://your-app.vercel.app
 */

const BASE_URL = (
  process.argv[2] ??
  process.env.SMOKE_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

async function main() {
  console.log(`Running SeatSmart smoke test against ${BASE_URL}`);

  // 1. Health check
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  if (!healthRes.ok) throw new Error(`Health check failed: ${healthRes.status}`);
  console.log("1. Health check passed (200)");

  // 2. Upload sample rooms, teachers, and students CSVs
  const roomsCsv = [
    "roomCode,building,rows,cols,capacity",
    "SMK-101,Smoke Block,3,4,12",
    "SMK-102,Smoke Block,3,4,12"
  ].join("\n");

  const teachersCsv = [
    "employeeId,name,department,email,availableSlots,maxDuties",
    "FAC-S1,Dr Smoke One,CSE,s1@seatsmart.edu,ALL,5",
    "FAC-S2,Dr Smoke Two,ECE,s2@seatsmart.edu,ALL,5"
  ].join("\n");

  const studentsCsv = [
    "rollNumber,name,department,subjectCode,examDate,examSlot",
    "CS2026-001,Aarav Sharma,CSE,CS101,2026-12-15,09:30-12:30",
    "EC2026-002,Diya Patel,ECE,EC102,2026-12-15,09:30-12:30",
    "ME2026-003,Ishaan Reddy,ME,ME103,2026-12-15,09:30-12:30",
    "MA2026-004,Sanya Gupta,MATH,MA104,2026-12-15,09:30-12:30"
  ].join("\n");

  for (const [kind, content] of [
    ["rooms", roomsCsv],
    ["teachers", teachersCsv],
    ["students", studentsCsv]
  ] as const) {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", new File([content], `${kind}.csv`, { type: "text/csv" }));

    const uploadRes = await fetch(`${BASE_URL}/api/admin/upload`, {
      method: "POST",
      body: form
    });
    if (!uploadRes.ok) {
      throw new Error(`CSV upload (${kind}) failed: ${uploadRes.status} ${await uploadRes.text()}`);
    }
  }
  console.log("2. CSV uploads (rooms, teachers, students) passed");

  // 3. Run solver & roster
  const solveRes = await fetch(`${BASE_URL}/api/admin/solve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ invigilatorsPerRoom: 1 })
  });
  if (!solveRes.ok) {
    throw new Error(`Solver failed: ${solveRes.status} ${await solveRes.text()}`);
  }
  console.log("3. Solver & invigilator roster generation passed");

  // 4. Public lookup: correct roll + name works; wrong name and missing name are refused
  const lookupUrl = (roll: string, name?: string) =>
    `${BASE_URL}/api/lookup?rollNumber=${encodeURIComponent(roll)}${
      name === undefined ? "" : `&name=${encodeURIComponent(name)}`
    }`;

  const ownLookupRes = await fetch(lookupUrl("CS2026-001", "aarav  SHARMA"));
  if (!ownLookupRes.ok) {
    throw new Error(`Own seat lookup failed: ${ownLookupRes.status}`);
  }
  const wrongNameRes = await fetch(lookupUrl("EC2026-002", "Someone Else"));
  if (wrongNameRes.status !== 404) {
    throw new Error(`Expected 404 for wrong-name lookup, got ${wrongNameRes.status}`);
  }
  const noNameRes = await fetch(lookupUrl("EC2026-002"));
  if (noNameRes.status !== 400) {
    throw new Error(`Expected 400 when name is missing, got ${noNameRes.status}`);
  }
  console.log("4. Seat lookup (roll + name) and privacy checks passed");

  // 5. Restore full 200-student demo seed
  const seedRes = await fetch(`${BASE_URL}/api/admin/seed`, {
    method: "POST"
  });
  if (!seedRes.ok) {
    throw new Error(`Demo seed restore failed: ${seedRes.status}`);
  }
  console.log("5. Demo campus dataset restored (200 students, 6 rooms, 10 teachers)");
  console.log("\nALL SMOKE TESTS PASSED.");
}

main().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exit(1);
});
