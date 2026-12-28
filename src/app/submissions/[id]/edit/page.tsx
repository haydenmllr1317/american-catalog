import { notFound, redirect } from "next/navigation";
import Header from "../../../../components/header";
import PhotoForm from "../../../../components/photo-form";
import { viewer, userBackend } from "../../../../lib/backend";
import { maxImageBytes } from "../../../../lib/images";
import { today } from "../../../../lib/calendar";
import { UUID } from "../../../../lib/validation";
import type { Submission } from "../../../../lib/types";
export default async function Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await viewer();
  if (!actor) redirect("/sign-in");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const client = await userBackend();
  const { data, error } = await client
    .from("catalog_submissions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (
    error ||
    !data ||
    data.contributor_id !== actor.id ||
    !actor.verified ||
    actor.profile?.status !== "active"
  )
    notFound();
  return (
    <main>
      <Header actor={actor} />
      <h2>Edit photograph</h2>
      <PhotoForm
        existing={data as Submission}
        latest={today()}
        maxBytes={maxImageBytes()}
      />
    </main>
  );
}
