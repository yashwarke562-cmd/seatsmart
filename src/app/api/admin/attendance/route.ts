import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mutateStore, readStore } from "@/lib/store";
import { guardMutation, guardRead, AUDIT_ACTOR } from "@/lib/security/guard";
import { markAttendance } from "@/lib/attendance/service";
import { buildCsv } from "@/lib/csv/export";
import { safeRoute } from "@/lib/http/safe-route";

const bodySchema = z.object({ token: z.string().min(1).max(200) });

async function handlePOST(req: NextRequest) {
  const blocked = guardMutation(req, "attendance");
  if (blocked) return blocked;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "A QR token is required." }, { status: 400 });
  const result = await mutateStore((draft, nextId) => {
    const r = markAttendance(draft, parsed.data.token, nextId);
    if (r.ok) {
      draft.auditLogs.push({
        id: nextId(),
        actor: AUDIT_ACTOR,
        action: "ATTENDANCE_MARKED",
        details: `${r.record.rollNumber} present in ${r.record.roomCode}`,
        createdAt: r.record.markedAt
      });
    }
    return r;
  });
  if (result.ok) return NextResponse.json({ record: result.record });
  return NextResponse.json({ error: result.message, code: result.code }, { status: result.code === "DUPLICATE" ? 409 : 404 });
}

async function handleGET(req: NextRequest) {
  const blocked = guardRead(req, "attendance-report");
  if (blocked) return blocked;
  const store = await readStore();
  const presentKeys = new Set(store.attendance.map((r) => `${r.studentId}|${r.examDate}|${r.examSlot}`));
  const rows = store.seatAssignments.map((a) => [
    a.examDate, a.examSlot, a.roomCode, a.seatLabel, a.rollNumber, a.studentName, a.subjectCode,
    presentKeys.has(`${a.studentId}|${a.examDate}|${a.examSlot}`) ? "Present" : "Absent"
  ]);
  const csv = buildCsv(["Exam Date", "Exam Slot", "Room", "Seat", "Roll Number", "Student", "Subject", "Status"], rows);
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="attendance.csv"' }
  });
}

export const POST = safeRoute(handlePOST);
export const GET = safeRoute(handleGET);
