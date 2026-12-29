import Link from "next/link";
import type { Profile } from "../lib/types";
export default function Header({
  actor,
  home = false,
}: {
  actor: { profile: Profile | null } | null;
  home?: boolean;
}) {
  return (
    <header className="site-header">
      <h1>
        {home ? "AMERICAN CATALOG" : <Link href="/">AMERICAN CATALOG</Link>}
      </h1>
      {actor?.profile?.status === "active" && (
        <nav aria-label="Main navigation">
          <Link href="/">Feed</Link>
          <Link href="/submit">Submit</Link>
        </nav>
      )}
    </header>
  );
}
