import EntryActions from "../components/entry-actions";
import Masthead from "../components/masthead";
import Header from "../components/header";
import Filter from "../components/filter";
import Photograph from "../components/photo";
import ActionForm from "../components/action-form";
import { publicationSlots } from "../lib/publication-slots";
import { adminBackend, userBackend, viewer } from "../lib/backend";
import { configured } from "../lib/public-config";
import { UUID } from "../lib/validation";
import { monthPages, monthLabel, type MonthCount } from "../lib/calendar";
import type { Contributor, Submission } from "../lib/types";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filter =
    typeof params.contributor === "string" && UUID.test(params.contributor)
      ? params.contributor
      : null;
  const page =
    typeof params.page === "string" && /^[1-9]\d{0,4}$/.test(params.page)
      ? Number(params.page)
      : 1;
  const actor = await viewer();
  if (!actor?.verified || actor.profile?.status !== "active")
    return (
      <main className="catalog-entrance">
        <Masthead
          href={
            actor?.verified && actor.profile?.status === "invited"
              ? "/onboarding"
              : "/sign-in"
          }
        />
      </main>
    );
  const entries: Submission[] = [];
  let slots = new Map<string, number>();
  let contributors: Contributor[] = [],
    pages: MonthCount[][] = [],
    unavailable = !configured;
  if (configured) {
    const client = await userBackend();
    const profiles = await client
      .from("catalog_profiles")
      .select("id,username")
      .order("username");
    unavailable = Boolean(profiles.error);
    contributors = profiles.data ?? [];
    const allGroups: MonthCount[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .rpc("catalog_month_counts", { p_contributor: filter })
        .range(offset, offset + 499);
      if (result.error) {
        unavailable = true;
        break;
      }
      const batch = (result.data ?? []) as MonthCount[];
      allGroups.push(...batch.map((g) => ({ ...g, total: Number(g.total) })));
      if (batch.length < 500) break;
    }
    pages = monthPages(allGroups);
    const groups = pages[page - 1];
    if (groups?.length) {
      const first = groups.at(-1)!.month + "-01";
      // A selected month's final date is computed without timezone conversion.
      const [year, month] = groups[0].month.split("-").map(Number);
      const end = `${groups[0].month}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`;
      const total = groups.reduce((n, g) => n + g.total, 0);
      // Supabase caps a response; batch only the current page's records so an
      // unusually large month is still returned in full, without loading assets.
      for (let offset = 0; offset < total; offset += 500) {
        let query = client
          .from("catalog_submissions")
          .select(
            "id,contributor_id,photo_date,description,image_path,width,height,created_at,updated_at,contributor:catalog_profiles!catalog_submissions_contributor_id_fkey(username)",
          )
          .gte("photo_date", first)
          .lte("photo_date", end)
          .order("photo_date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, Math.min(offset + 499, total - 1));
        if (filter) query = query.eq("contributor_id", filter);
        const result = await query;
        if (result.error) {
          unavailable = true;
          break;
        }
        entries.push(...((result.data ?? []) as unknown as Submission[]));
      }
    }
  }
  // The member and RLS checks above establish which visible entries may be read.
  // Only their slot numbers are fetched server-side; the private ledger stays private.
  if (!unavailable && entries.length) {
    try {
      slots = await publicationSlots(
        adminBackend(),
        entries.map((entry) => entry.id),
      );
    } catch {
      unavailable = true;
    }
  }
  const href = (n: number) =>
    `/?${new URLSearchParams({ ...(filter ? { contributor: filter } : {}), page: String(n) })}`;
  return (
    <main>
      <Header actor={actor} home />
      <div className="filter">
        <Filter contributors={contributors} value={filter} />
      </div>
      {params.saved === "1" && (
        <p role="status">
          Photograph saved.
          {typeof params.remaining === "string" &&
          /^\d{1,2}$/.test(params.remaining) &&
          typeof params.year === "string" &&
          /^\d{4}$/.test(params.year)
            ? ` ${params.year} — ${params.remaining} of 10 photographs remaining.`
            : ""}
        </p>
      )}
      {params.removed === "1" && (
        <p role="status">
          Photograph removed. Its annual publication slot remains used.
        </p>
      )}
      {unavailable ? (
        <p className="empty">
          The photographic archive is not available right now.
        </p>
      ) : !entries.length ? (
        <p className="empty">No photographs on this page.</p>
      ) : (
        entries.map((entry, i) => (
          <EntryActions
            key={entry.id}
            className="entry"
            enabled={Boolean(
              actor?.verified &&
              actor.profile?.status === "active" &&
              (entry.contributor_id === actor.id ||
                actor.profile.role === "admin"),
            )}
            actions={
              <div className="paper-controls">
                {entry.contributor_id === actor?.id && (
                  <a href={`/submissions/${entry.id}/edit`}>Edit</a>
                )}
                <ActionForm
                  endpoint={`/api/submissions/${entry.id}`}
                  method="DELETE"
                  label="Delete"
                  confirm="Delete this photograph? Its annual allowance will not be restored."
                  inline
                />
              </div>
            }
          >
            {i === 0 ||
            entries[i - 1].photo_date.slice(0, 7) !==
              entry.photo_date.slice(0, 7) ? (
              <h2 className="month-heading">
                {monthLabel(entry.photo_date.slice(0, 7))}
              </h2>
            ) : null}
            <Photograph
              entry={entry}
              first={i === 0}
              publicationSlot={slots.get(entry.id)}
            />
          </EntryActions>
        ))
      )}
      {!unavailable && (page > 1 || page < pages.length) && (
        <nav className="pagination" aria-label="Archive pages">
          {page > 1 ? <a href={href(page - 1)}>Newer</a> : <span />}
          {page < pages.length && <a href={href(page + 1)}>Older</a>}
        </nav>
      )}
    </main>
  );
}
