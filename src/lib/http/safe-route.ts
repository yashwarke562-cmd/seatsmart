import { NextResponse } from "next/server";
import { StorageError } from "@/lib/store";

export type StorageFailureKind = "storage" | "unknown";

export function classifyStorageError(err: unknown): StorageFailureKind {
  return err instanceof StorageError ? "storage" : "unknown";
}

export const STORAGE_MESSAGE =
  "The data file could not be read or written. Check that the data folder is writable (or set DATA_FILE in .env) and restart the server.";

/**
 * Wraps a route handler so storage problems return a clear JSON error (503) instead of an
 * HTML crash page. Only the error name is logged, never request data, so no personal data
 * (names, roll numbers) can end up in server logs.
 */
export function safeRoute<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      if (classifyStorageError(err) === "storage") {
        return NextResponse.json({ error: STORAGE_MESSAGE, code: "storage" }, { status: 503 });
      }
      console.error("Unhandled API error:", {
        name: err instanceof Error ? err.name : "unknown"
      });
      return NextResponse.json(
        { error: "Something went wrong on the server. Please try again." },
        { status: 500 }
      );
    }
  };
}
