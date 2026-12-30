import Link from "next/link";
import AtomicLandscape from "./atomic-landscape";
export default function Masthead({ href = "/" }: { href?: string }) {
  return (
    <h1 className="masthead">
      <Link href={href} aria-label="AMERICAN CATALOG">
        <span className="masthead-word" aria-hidden="true">AMERICAN</span>
        <AtomicLandscape />
        <span className="masthead-word" aria-hidden="true">CATALOG</span>
      </Link>
    </h1>
  );
}
