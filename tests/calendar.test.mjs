import { test } from "node:test";
import assert from "node:assert/strict";
import { monthPages, photoDate, today } from "../src/lib/calendar.ts";
const groups = (counts) =>
  counts.map((total, i) => ({
    month: `2025-${String(12 - i).padStart(2, "0")}`,
    total,
  }));
test("pagination keeps complete months and oversized months together", () => {
  for (const [input, expected] of [
    [
      [6, 3, 3],
      [9, 3],
    ],
    [
      [10, 4],
      [10, 4],
    ],
    [
      [14, 3],
      [14, 3],
    ],
    [
      [3, 14, 2],
      [3, 14, 2],
    ],
    [[0, 2, 0, 3], [5]],
  ])
    assert.deepEqual(
      monthPages(groups(input)).map((p) => p.reduce((n, g) => n + g.total, 0)),
      expected,
    );
  assert.deepEqual(monthPages([]), []);
});
test("date-only validation and Denver year transition are stable", () => {
  assert.equal(today(new Date("2027-01-01T06:30:00Z")), "2026-12-31");
  assert.equal(today(new Date("2027-01-01T07:30:00Z")), "2027-01-01");
  assert.equal(photoDate("2024-02-29", "2025-01-01"), "2024-02-29");
  for (const date of ["2023-02-29", "2025-02-30", "2027-01-01", "0000-01-01"])
    assert.throws(() => photoDate(date, "2026-12-31"));
});
