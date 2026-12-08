import { z } from "zod";
import { parseCsvText } from "./parser";

export type CsvUploadKind = "students" | "rooms" | "teachers";

export interface CsvRowError {
  row: number;
  field: string;
  message: string;
}

export const studentCsvRowSchema = z.object({
  rollNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,32}$/, "Roll number must be 2-32 alphanumeric, _ or - characters"),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  department: z.string().trim().min(1, "Department is required").max(40),
  subjectCode: z
    .string()
    .trim()
    .min(2, "Subject code must be at least 2 characters")
    .max(20)
    .transform((v) => v.toUpperCase()),
  examDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Exam date must follow YYYY-MM-DD"),
  examSlot: z.string().trim().min(1, "Exam slot is required").max(30)
});

export const roomCsvRowSchema = z
  .object({
    roomCode: z.string().trim().min(1, "Room code is required").max(30),
    building: z.string().trim().min(1, "Building is required").max(60),
    rows: z.coerce.number().int().min(1, "Rows must be >= 1").max(50, "Rows must be <= 50"),
    cols: z.coerce.number().int().min(1, "Cols must be >= 1").max(50, "Cols must be <= 50"),
    capacity: z.coerce.number().int().min(1, "Capacity must be >= 1").max(2500)
  })
  .refine((data) => data.capacity <= data.rows * data.cols, {
    message: "Capacity cannot exceed rows * cols",
    path: ["capacity"]
  });

export const teacherCsvRowSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,32}$/, "Employee ID must be 2-32 alphanumeric, _ or - characters"),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  department: z.string().trim().min(1, "Department is required").max(40),
  email: z.string().trim().email("Valid email address is required"),
  availableSlots: z
    .string()
    .trim()
    .transform((v) => (v.length === 0 ? "ALL" : v)),
  maxDuties: z.preprocess(
    (v) => (v === undefined || v === "" ? 10 : v),
    z.coerce.number().int().min(1, "maxDuties must be >= 1").max(50, "maxDuties must be <= 50")
  )
});

export type StudentCsvInput = z.infer<typeof studentCsvRowSchema>;
export type RoomCsvInput = z.infer<typeof roomCsvRowSchema>;
export type TeacherCsvInput = z.infer<typeof teacherCsvRowSchema>;

const REQUIRED_HEADERS: Record<CsvUploadKind, string[]> = {
  students: ["rollNumber", "name", "department", "subjectCode", "examDate", "examSlot"],
  rooms: ["roomCode", "building", "rows", "cols", "capacity"],
  teachers: ["employeeId", "name", "department", "email", "availableSlots"]
};

export type CsvValidationResult<T> = { ok: true; data: T[] } | { ok: false; errors: CsvRowError[] };

export function validateStudentsCsv(csvText: string): CsvValidationResult<StudentCsvInput> {
  return validateWithSchema(
    csvText,
    "students",
    studentCsvRowSchema,
    (row) => `${row.rollNumber}::${row.examDate}::${row.examSlot}`
  );
}

export function validateRoomsCsv(csvText: string): CsvValidationResult<RoomCsvInput> {
  return validateWithSchema(csvText, "rooms", roomCsvRowSchema, (row) => row.roomCode);
}

export function validateTeachersCsv(csvText: string): CsvValidationResult<TeacherCsvInput> {
  return validateWithSchema(csvText, "teachers", teacherCsvRowSchema, (row) => row.employeeId);
}

function validateWithSchema<T>(
  csvText: string,
  kind: CsvUploadKind,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  uniqueKeyFn: (item: T) => string
): CsvValidationResult<T> {
  const { headers, rows } = parseCsvText(csvText);

  if (headers.length === 0 || rows.length === 0) {
    return {
      ok: false,
      errors: [
        {
          row: 1,
          field: "file",
          message: "CSV must include a header row and at least one data row."
        }
      ]
    };
  }

  const missingHeaders = REQUIRED_HEADERS[kind].filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    return {
      ok: false,
      errors: [
        {
          row: 1,
          field: "headers",
          message: `Missing required column(s): ${missingHeaders.join(", ")}`
        }
      ]
    };
  }

  const errors: CsvRowError[] = [];
  const validRows: T[] = [];
  const seenKeys = new Set<string>();

  for (const { rowNumber, record } of rows) {
    const parsed = schema.safeParse(record);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          row: rowNumber,
          field: issue.path.join(".") || "row",
          message: issue.message
        });
      }
      continue;
    }

    const key = uniqueKeyFn(parsed.data);
    if (seenKeys.has(key)) {
      errors.push({
        row: rowNumber,
        field: "duplicate",
        message: `Duplicate record key (${key}) in uploaded CSV.`
      });
      continue;
    }

    seenKeys.add(key);
    validRows.push(parsed.data);
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 50) };
  }

  return { ok: true, data: validRows };
}
