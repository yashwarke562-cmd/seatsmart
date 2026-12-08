import { NextRequest, NextResponse } from "next/server";
import { mutateStore } from "@/lib/store";
import { AUDIT_ACTOR, guardMutation } from "@/lib/security/guard";
import { validateCsvFileMeta } from "@/lib/csv/parser";
import {
  type CsvUploadKind,
  validateRoomsCsv,
  validateStudentsCsv,
  validateTeachersCsv
} from "@/lib/csv/schemas";
import { safeRoute } from "@/lib/http/safe-route";

const VALID_KINDS = new Set<CsvUploadKind>(["students", "rooms", "teachers"]);

async function handlePOST(req: NextRequest) {
  const blocked = guardMutation(req, "upload");
  if (blocked) return blocked;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data payload." }, { status: 400 });
  }

  const kindRaw = formData.get("kind");
  const file = formData.get("file");

  if (typeof kindRaw !== "string" || !VALID_KINDS.has(kindRaw as CsvUploadKind)) {
    return NextResponse.json(
      { error: "Invalid upload kind. Expected 'students', 'rooms', or 'teachers'." },
      { status: 400 }
    );
  }
  const kind = kindRaw as CsvUploadKind;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "CSV file is required." }, { status: 400 });
  }

  const metaError = validateCsvFileMeta({
    name: file.name,
    size: file.size,
    type: file.type
  });
  if (metaError) {
    return NextResponse.json({ error: metaError }, { status: 400 });
  }

  const csvText = await file.text();

  if (kind === "students") {
    const result = validateStudentsCsv(csvText);
    if (!result.ok) {
      return NextResponse.json(
        { error: "CSV validation failed.", errors: result.errors },
        { status: 400 }
      );
    }

    await mutateStore((draft, nextId) => {
      const now = new Date().toISOString();
      draft.invigilationDuties = [];
      draft.seatAssignments = [];
      draft.students = result.data.map((row) => ({ id: nextId(), createdAt: now, ...row }));
      draft.auditLogs.push({
        id: nextId(),
        actor: AUDIT_ACTOR,
        action: "UPLOAD_STUDENTS_CSV",
        details: `Uploaded ${result.data.length} student records from ${file.name}.`,
        createdAt: now
      });
    });

    return NextResponse.json({ ok: true, kind, insertedCount: result.data.length });
  }

  if (kind === "rooms") {
    const result = validateRoomsCsv(csvText);
    if (!result.ok) {
      return NextResponse.json(
        { error: "CSV validation failed.", errors: result.errors },
        { status: 400 }
      );
    }

    await mutateStore((draft, nextId) => {
      draft.invigilationDuties = [];
      draft.seatAssignments = [];
      draft.rooms = result.data.map((row) => ({ id: nextId(), ...row }));
      draft.auditLogs.push({
        id: nextId(),
        actor: AUDIT_ACTOR,
        action: "UPLOAD_ROOMS_CSV",
        details: `Uploaded ${result.data.length} rooms from ${file.name}.`,
        createdAt: new Date().toISOString()
      });
    });

    return NextResponse.json({ ok: true, kind, insertedCount: result.data.length });
  }

  const result = validateTeachersCsv(csvText);
  if (!result.ok) {
    return NextResponse.json(
      { error: "CSV validation failed.", errors: result.errors },
      { status: 400 }
    );
  }

  await mutateStore((draft, nextId) => {
    draft.invigilationDuties = [];
    draft.teachers = result.data.map((row) => ({ id: nextId(), ...row }));
    draft.auditLogs.push({
      id: nextId(),
      actor: AUDIT_ACTOR,
      action: "UPLOAD_TEACHERS_CSV",
      details: `Uploaded ${result.data.length} teachers from ${file.name}.`,
      createdAt: new Date().toISOString()
    });
  });

  return NextResponse.json({ ok: true, kind, insertedCount: result.data.length });
}

export const POST = safeRoute(handlePOST);
