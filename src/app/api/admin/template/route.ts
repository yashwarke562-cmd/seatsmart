import { NextRequest, NextResponse } from "next/server";
import { guardRead } from "@/lib/security/guard";
import { generateDemoCampusData } from "@/lib/store/seed-data";
import { buildCsv } from "@/lib/csv/export";
import { safeRoute } from "@/lib/http/safe-route";

async function handleGET(req: NextRequest) {
  const blocked = guardRead(req, "template");
  if (blocked) return blocked;

  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") ?? "students";
  const demo = generateDemoCampusData();

  if (kind === "rooms") {
    const csv = buildCsv(
      ["roomCode", "building", "rows", "cols", "capacity"],
      demo.rooms.map((r) => [r.roomCode, r.building, r.rows, r.cols, r.capacity])
    );
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sample-rooms.csv"'
      }
    });
  }

  if (kind === "teachers") {
    const csv = buildCsv(
      ["employeeId", "name", "department", "email", "availableSlots", "maxDuties"],
      demo.teachers.map((t) => [
        t.employeeId,
        t.name,
        t.department,
        t.email,
        t.availableSlots,
        t.maxDuties
      ])
    );
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sample-teachers.csv"'
      }
    });
  }

  const csv = buildCsv(
    ["rollNumber", "name", "department", "subjectCode", "examDate", "examSlot"],
    demo.students
      .slice(0, 20)
      .map((s) => [s.rollNumber, s.name, s.department, s.subjectCode, s.examDate, s.examSlot])
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sample-students.csv"'
    }
  });
}

export const GET = safeRoute(handleGET);
