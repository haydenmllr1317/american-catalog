import { redirect } from "next/navigation";
import Header from "../../components/header";
import PhotoForm from "../../components/photo-form";
import { viewer } from "../../lib/backend";
import { maxImageBytes } from "../../lib/images";
import { today } from "../../lib/calendar";
export default async function Submit() {
  const actor = await viewer();
  if (!actor) redirect("/sign-in");
  if (actor.profile?.status === "invited") redirect("/onboarding");
  return (
    <main>
      <Header actor={actor} />
      <h2>Submit a photograph</h2>
      {actor.verified && actor.profile?.status === "active" ? (
        <PhotoForm latest={today()} maxBytes={maxImageBytes()} />
      ) : (
        <p>Your account does not have posting access.</p>
      )}
    </main>
  );
}
