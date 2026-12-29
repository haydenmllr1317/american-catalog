export class InputError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function text(
  value: unknown,
  label: string,
  maximum: number,
  required = true,
): string {
  if (typeof value !== "string") throw new InputError(`${label} must be text.`);
  const result = value.trim();
  if ((required && !result) || result.length > maximum || /\u0000/.test(result))
    throw new InputError(
      `${label} must contain ${required ? "1" : "0"}–${maximum} characters.`,
    );
  return result;
}
export function email(value: unknown) {
  const result = text(value, "Email", 320).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result))
    throw new InputError("Enter a valid email address.");
  return result;
}
export function username(value: unknown) {
  if (typeof value !== "string" || !/^[A-Za-z]{1,32}$/.test(value))
    throw new InputError(
      "Use 1–32 letters only, without spaces, numbers, or punctuation.",
    );
  return value;
}
export function uuid(value: unknown, label = "Identifier") {
  if (typeof value !== "string" || !UUID.test(value))
    throw new InputError(`${label} is invalid.`);
  return value;
}
export function checkOrigin(origin: string | null, site: string) {
  if (!origin || new URL(site).origin !== origin)
    throw new InputError(
      "This request must come from the AMERICAN CATALOG website.",
      403,
    );
}

export const DESCRIPTION_LIMIT = 30;
export function photoDescription(value: unknown) {
  return text(value, "Description", DESCRIPTION_LIMIT);
}
