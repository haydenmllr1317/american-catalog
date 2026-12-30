import Link from "next/link";
import styles from "./header.module.css";
import type { ReactNode } from "react";
import Masthead from "./masthead";
import type { Profile } from "../lib/types";
export default function Header({
  actor,
  home = false,
  filter,
}: {
  actor: { profile: Profile | null } | null;
  home?: boolean;
  filter?: ReactNode;
}) {
  return (
    <header className={home ? `site-header ${styles.feed}` : "site-header"}>
      <Masthead />
      {actor?.profile?.status === "active" && (
        <nav aria-label="Main navigation">
          <Link href="/submit">Submit</Link>
          {filter && <div className="filter">{filter}</div>}
        </nav>
      )}
    </header>
  );
}
