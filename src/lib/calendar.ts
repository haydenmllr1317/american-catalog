import { InputError } from "./validation.ts";
export function today(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"]
    .map((type) => parts.find((p) => p.type === type)!.value)
    .join("-");
}
export function photoDate(value: unknown, latest = today()): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "0001-01-01" ||
    value > latest
  )
    throw new InputError(
      "Choose a valid photograph date that is not in the future.",
    );
  const parsed = new Date(value + "T12:00:00Z");
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  )
    throw new InputError("Choose a valid calendar date.");
  return value;
}
export type MonthCount = { month: string; total: number };
export function monthPages(groups: MonthCount[], target = 10): MonthCount[][] {
  const pages: MonthCount[][] = [];
  let current: MonthCount[] = [],
    count = 0;
  for (const group of groups) {
    if (group.total <= 0) continue;
    if (current.length && count + group.total > target) {
      pages.push(current);
      current = [];
      count = 0;
    }
    current.push(group);
    count += group.total;
    if (count >= target) {
      pages.push(current);
      current = [];
      count = 0;
    }
  }
  if (current.length) pages.push(current);
  return pages;
}
export function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(month + "-01T12:00:00Z"));
}
