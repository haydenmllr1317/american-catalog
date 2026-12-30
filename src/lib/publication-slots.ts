import type { SupabaseClient } from "@supabase/supabase-js";

type VisiblePhoto = { id: string; contributor_id: string; photo_date: string };
// Display ordinals are separate from reusable quota slots. Query the member's
// RLS-protected view of each complete contributor/year, independent of pagination.
export async function publicationSlots(
  client: Pick<SupabaseClient, "from">,
  entries: VisiblePhoto[],
) {
  const numbers = new Map<string, number>();
  const groups = new Map<string, VisiblePhoto[]>();
  for (const entry of entries) {
    const key = `${entry.contributor_id}:${entry.photo_date.slice(0, 4)}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  for (const group of groups.values()) {
    const first = group[0], year = first.photo_date.slice(0, 4);
    const { data, error } = await client.from("catalog_submissions")
      .select("id")
      .eq("contributor_id", first.contributor_id)
      .gte("photo_date", `${year}-01-01`)
      .lte("photo_date", `${year}-12-31`)
      .order("photo_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(11);
    if (error || !data || data.length > 10 || new Set(data.map(row => row.id)).size !== data.length)
      throw new Error("Could not load photograph numbers");
    for (const entry of group) {
      const index = data.findIndex(row => row.id === entry.id);
      if (index < 0) throw new Error("Missing photograph number");
      numbers.set(entry.id, index + 1);
    }
  }
  return numbers;
}
