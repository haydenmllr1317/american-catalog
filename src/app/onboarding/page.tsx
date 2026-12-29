import { redirect } from "next/navigation";
import Header from "../../components/header";
import ActionForm from "../../components/action-form";
import { viewer } from "../../lib/backend";
export default async function Onboarding() {
  const actor = await viewer();
  if (!actor) redirect("/sign-in");
  if (actor.profile?.status === "active") redirect("/");
  return (
    <main>
      <Header actor={actor} />
      <h2>Join AMERICAN CATALOG</h2>
      {!actor.verified || actor.profile?.status !== "invited" ? (
        <p>A verified invitation is required to contribute.</p>
      ) : (
        <ActionForm endpoint="/api/onboarding" label="Continue">
          <p>
            AMERICAN CATALOG is a collective photographic journal. Each
            contributor may publish ten photographs per calendar year. Choose
            them deliberately.
          </p>
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            required
            maxLength={32}
            autoComplete="username"
            pattern="[A-Za-z0-9_\-]+"
          />
          <p className="field-help">
            Letters, numbers, underscores, or hyphens, without spaces.
          </p>
          <label>
            <input type="checkbox" name="acknowledged" required /> I understand
            that photographs are visible only to invited, signed-in members and
            publication uses one of ten permanent slots for the photograph’s
            calendar year, even if the entry is later deleted.
          </label>
        </ActionForm>
      )}
    </main>
  );
}
