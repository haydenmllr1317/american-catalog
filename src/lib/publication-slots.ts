import type { SupabaseClient } from "@supabase/supabase-js";

// Call only with IDs already returned by the member's RLS-protected feed query.
// Read the immutable publication number, not the position in a filtered feed.
export async function publicationSlots(
  client: Pick<SupabaseClient, "from">,
  authorizedIds: string[],
) {
  const slots = new Map<string, number>();
  for (let offset = 0; offset < authorizedIds.length; offset += 100) {
    const batch = authorizedIds.slice(offset, offset + 100);
    const { data, error } = await client
      .from("catalog_publications")
      .select("submission_id,slot")
      .in("submission_id", batch);
    if (error) throw new Error("Could not load publication numbers");
    for (const row of data ?? []) {
      if (
        !batch.includes(row.submission_id) ||
        !Number.isInteger(row.slot) ||
        row.slot < 1 ||
        row.slot > 10
      )
        throw new Error("Invalid publication number");
      slots.set(row.submission_id, row.slot);
    }
    if (batch.some((id) => !slots.has(id)))
      throw new Error("Missing publication number");
  }
  return slots;
}
