import { test } from "node:test";
import assert from "node:assert/strict";
import { photoDescription, DESCRIPTION_LIMIT } from "../src/lib/validation.ts";
test("description accepts a short phrase and the 30-character boundary, rejecting blank or longer text", () => {
  assert.equal(DESCRIPTION_LIMIT, 30);
  assert.equal(photoDescription(" Winter light. "), "Winter light.");
  assert.equal(photoDescription("a".repeat(30)).length, 30);
  for (const text of ["a".repeat(31), "   ", null, 12, "bad\0text"])
    assert.throws(() => photoDescription(text));
});
