import { test } from "node:test";
import assert from "node:assert/strict";
import { publicationSlots } from "../src/lib/publication-slots.ts";
function clientFor(resolve, calls = []) {
  return {
    from(table) {
      assert.equal(table, "catalog_publications");
      return {
        select(columns) {
          assert.equal(columns, "submission_id,slot");
          return {
            in(column, ids) {
              assert.equal(column, "submission_id");
              calls.push(ids);
              return Promise.resolve(resolve(ids));
            },
          };
        },
      };
    },
  };
}
test("publication numbers preserve ledger gaps and are scoped to visible IDs", async () => {
  const calls = [];
  const slots = await publicationSlots(
    clientFor(
      (ids) => ({
        data: ids.map((id) => ({
          submission_id: id,
          slot: id === "later" ? 3 : 1,
        })),
        error: null,
      }),
      calls,
    ),
    ["later", "earlier"],
  );
  assert.equal(slots.get("later"), 3);
  assert.equal(slots.get("earlier"), 1);
  assert.deepEqual(calls, [["later", "earlier"]]);
});
test("empty feeds do not query the ledger; large feeds use bounded batches", async () => {
  const calls = [];
  const client = clientFor(
    (ids) => ({
      data: ids.map((id) => ({ submission_id: id, slot: 1 })),
      error: null,
    }),
    calls,
  );
  assert.equal((await publicationSlots(client, [])).size, 0);
  assert.deepEqual(calls, []);
  const ids = Array.from({ length: 205 }, (_, i) => String(i));
  assert.equal((await publicationSlots(client, ids)).size, 205);
  assert.deepEqual(
    calls.map((c) => c.length),
    [100, 100, 5],
  );
  assert.deepEqual(calls.flat(), ids);
});
test("failed, missing, out-of-scope or invalid publication numbers are never invented", async () => {
  for (const result of [
    { data: null, error: { message: "failed" } },
    { data: [], error: null },
    { data: [{ submission_id: "other", slot: 1 }], error: null },
    ...[-1, 0, 11, 1.5, null].map((slot) => ({
      data: [{ submission_id: "visible", slot }],
      error: null,
    })),
  ]) {
    await assert.rejects(() =>
      publicationSlots(
        clientFor(() => result),
        ["visible"],
      ),
    );
  }
});
