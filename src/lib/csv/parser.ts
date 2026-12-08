export const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MIME_TYPES = new Set([
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "text/plain",
  ""
]);

export function validateCsvFileMeta(file: {
  name: string;
  size: number;
  type: string;
}): string | null {
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return "Invalid file type: only .csv files are accepted.";
  }
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return `Unsupported MIME type (${file.type}). Upload a valid CSV file.`;
  }
  if (file.size <= 0) {
    return "Uploaded CSV file is empty.";
  }
  if (file.size > MAX_CSV_BYTES) {
    return `CSV file exceeds the 2 MB size limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`;
  }
  return null;
}

export interface ParsedCsv {
  headers: string[];
  rows: { rowNumber: number; record: Record<string, string> }[];
}

/**
 * RFC-4180-compatible CSV parser with UTF-8 BOM stripping and quoted-field support.
 */
export function parseCsvText(rawText: string): ParsedCsv {
  const text = rawText.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) matrix.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) matrix.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0)) matrix.push(row);
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0]!.map((h) => h.trim());
  const rows: { rowNumber: number; record: Record<string, string> }[] = [];

  for (let idx = 1; idx < matrix.length; idx++) {
    const values = matrix[idx]!;
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c]!;
      record[header] = values[c] ?? "";
    }
    rows.push({ rowNumber: idx + 1, record });
  }

  return { headers, rows };
}
