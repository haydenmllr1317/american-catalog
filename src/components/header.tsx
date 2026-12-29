import Link from "next/link";
import Masthead from "./masthead";
import type { Profile } from "../lib/types";
export default function Header({
  actor,
}: {
  actor: { profile: Profile | null } | null;
  home?: boolean;
}) {
  return (
    <header className="site-header">
      <Masthead />
      {actor?.profile?.status === "active" && (
        <nav aria-label="Main navigation">
          <Link href="/submit">Submit</Link>
        </nav>
      )}
    </header>
  );
}
