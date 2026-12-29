import Link from "next/link";
import AtomicFlag from "./atomic-flag";
export default function Masthead({ href = "/" }: { href?: string }) {
  return (
    <h1 className="masthead">
      <Link href={href}>
        <AtomicFlag />
        <span>AMERICAN CATALOG</span>
      </Link>
    </h1>
  );
}
