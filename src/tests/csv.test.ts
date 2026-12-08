import { describe, expect, it } from "vitest";
import { MAX_CSV_BYTES, parseCsvText, validateCsvFileMeta } from "@/lib/csv/parser";
import { validateRoomsCsv, validateStudentsCsv, validateTeachersCsv } from "@/lib/csv/schemas";
import { buildCsv, escapeCsvCell } from "@/lib/csv/export";

describe("CSV Validation & Safe Export", () => {
  it("enforces file extension, MIME type, non-empty, and 2 MB size limit", () => {
    expect(validateCsvFileMeta({ name: "bad.exe", size: 100, type: "text/csv" })).toContain(".csv");
    expect(
      validateCsvFileMeta({ name: "rooms.csv", size: 100, type: "application/pdf" })
    ).toContain("MIME");
    expect(validateCsvFileMeta({ name: "rooms.csv", size: 0, type: "text/csv" })).toContain(
      "empty"
    );
    expect(
      validateCsvFileMeta({ name: "rooms.csv", size: MAX_CSV_BYTES + 1, type: "text/csv" })
    ).toContain("2 MB");
    expect(validateCsvFileMeta({ name: "rooms.csv", size: 120, type: "text/csv" })).toBeNull();
  });

  it("parses quoted values and strips BOM", () => {
    const parsed = parseCsvText('\uFEFFrollNumber,name\r\n"CS-01","Sharma, Aarav"\r\n');
    expect(parsed.headers).toEqual(["rollNumber", "name"]);
    expect(parsed.rows[0]?.record.name).toBe("Sharma, Aarav");
  });

  it("returns row-level Zod errors for invalid student, room, and teacher CSVs", () => {
    const badStudents = [
      "rollNumber,name,department,subjectCode,examDate,examSlot",
      "X,A,CSE,CS101,15-12-2026,FN"
    ].join("\n");
    const sRes = validateStudentsCsv(badStudents);
    expect(sRes.ok).toBe(false);
    if (!sRes.ok) {
      expect(sRes.errors.some((e) => e.row === 2 && e.field === "examDate")).toBe(true);
    }

    const badRooms = ["roomCode,building,rows,cols,capacity", "AB1,Main,4,4,25"].join("\n");
    const rRes = validateRoomsCsv(badRooms);
    expect(rRes.ok).toBe(false);
    if (!rRes.ok) {
      expect(rRes.errors[0]?.field).toBe("capacity");
    }

    const badTeachers = [
      "employeeId,name,department,email,availableSlots",
      "FAC1,Dr Rao,CSE,not-an-email,ALL"
    ].join("\n");
    const tRes = validateTeachersCsv(badTeachers);
    expect(tRes.ok).toBe(false);
    if (!tRes.ok) {
      expect(tRes.errors[0]?.field).toBe("email");
    }
  });

  it("rejects empty CSV, missing required headers, and duplicate keys", () => {
    const emptyRes = validateStudentsCsv("");
    expect(emptyRes.ok).toBe(false);

    const missingColRes = validateRoomsCsv("roomCode,building\nR1,Main");
    expect(missingColRes.ok).toBe(false);
    if (!missingColRes.ok) {
      expect(missingColRes.errors[0]?.field).toBe("headers");
    }

    const dupTeachers = [
      "employeeId,name,department,email,availableSlots",
      "FAC-1,Dr One,CSE,one@seatsmart.edu,ALL",
      "FAC-1,Dr Two,ECE,two@seatsmart.edu,ALL"
    ].join("\n");
    const dupRes = validateTeachersCsv(dupTeachers);
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) {
      expect(dupRes.errors[0]?.field).toBe("duplicate");
    }
  });

  it("neutralizes CSV formula injection in exports", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    const csv = buildCsv(["Col"], [["=1+1"], ["Safe, Value"]]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('"Safe, Value"');
  });
});
