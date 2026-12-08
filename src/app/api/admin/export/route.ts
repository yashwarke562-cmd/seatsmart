import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/store";
import { byKeys } from "@/lib/store/sort";
import { guardRead } from "@/lib/security/guard";
import { buildCsv } from "@/lib/csv/export";
import { safeRoute } from "@/lib/http/safe-route";

async function handleGET(req: NextRequest) {
  const blocked = guardRead(req, "export");
  if (blocked) return blocked;

  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "room-charts";
  const store = await readStore();

  if (type === "roster") {
    const duties = [...store.invigilationDuties].sort(
      byKeys(
        (d) => d.examDate,
        (d) => d.examSlot,
        (d) => d.roomCode
      )
    );

    const csv = buildCsv(
      ["Exam Date", "Exam Slot", "Room Code", "Employee ID", "Teacher Name", "Department"],
      duties.map((d) => [
        d.examDate,
        d.examSlot,
        d.roomCode,
        d.employeeId,
        d.teacherName,
        d.department
      ])
    );

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="invigilator-roster.csv"'
      }
    });
  }

  if (type === "door-lists") {
    const rows = [...store.seatAssignments].sort(
      byKeys(
        (a) => a.examDate,
        (a) => a.examSlot,
        (a) => a.roomCode,
        (a) => a.rollNumber
      )
    );

    const csv = buildCsv(
      [
        "Exam Date",
        "Exam Slot",
        "Room Code",
        "Building",
        "Roll Number",
        "Student Name",
        "Subject Code",
        "Seat"
      ],
      rows.map((r) => [
        r.examDate,
        r.examSlot,
        r.roomCode,
        r.building,
        r.rollNumber,
        r.studentName,
        r.subjectCode,
        r.seatLabel
      ])
    );

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="door-lists.csv"'
      }
    });
  }

  // Default: room-charts
  const rows = [...store.seatAssignments].sort(
    byKeys(
      (a) => a.examDate,
      (a) => a.examSlot,
      (a) => a.roomCode,
      (a) => a.rowIndex,
      (a) => a.colIndex
    )
  );

  const csv = buildCsv(
    [
      "Exam Date",
      "Exam Slot",
      "Room Code",
      "Seat Label",
      "Row",
      "Col",
      "Roll Number",
      "Student Name",
      "Department",
      "Subject Code"
    ],
    rows.map((r) => [
      r.examDate,
      r.examSlot,
      r.roomCode,
      r.seatLabel,
      r.rowIndex + 1,
      r.colIndex + 1,
      r.rollNumber,
      r.studentName,
      r.department,
      r.subjectCode
    ])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="room-charts.csv"'
    }
  });
}

export const GET = safeRoute(handleGET);
