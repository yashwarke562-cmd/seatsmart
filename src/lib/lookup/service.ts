import { z } from "zod";

/**
 * The app has no accounts, so a student proves it is them by giving BOTH their roll number
 * and their registered full name. A bare roll number is not enough, because roll numbers are
 * sequential and easy to guess.
 */
export const lookupQuerySchema = z.object({
  rollNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,32}$/, "Invalid roll number format."),
  name: z.string().trim().min(2, "Name is required.").max(80, "Name is too long.")
});

export const GENERIC_LOOKUP_ERROR = "No seat assignment found for the provided details.";

/** Lower-cases, strips accents, and collapses whitespace/punctuation so "aarav  sharma" matches. */
export function normalizeName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function namesMatch(registeredName: string, typedName: string): boolean {
  const a = normalizeName(registeredName);
  const b = normalizeName(typedName);
  return a.length > 0 && a === b;
}
