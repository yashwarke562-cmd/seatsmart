import { NextResponse } from "next/server";
import { getDataFilePath, isEphemeralStorage, readStore } from "@/lib/store";
import { classifyStorageError } from "@/lib/http/safe-route";

/** GET /api/health is always 200. Add ?storage=1 to also test reading the data file. */
export async function GET(req: Request) {
  const base = { ok: true, service: "seatsmart", timestamp: new Date().toISOString() };
  const url = new URL(req.url);
  if (url.searchParams.get("storage") !== "1") {
    return NextResponse.json({ ...base, storage: "json-file", ephemeral: isEphemeralStorage() });
  }
  try {
    const store = await readStore();
    return NextResponse.json({
      ...base,
      storage: "ok",
      ephemeral: isEphemeralStorage(),
      file: getDataFilePath().split(/[\\/]/).pop(),
      students: store.students.length
    });
  } catch (err) {
    const kind = classifyStorageError(err);
    return NextResponse.json({ ...base, ok: false, storage: kind }, { status: 503 });
  }
}
