import Link from "next/link";
export default function Masthead({ href = "/" }: { href?: string }) {
  return (
    <h1 className="masthead">
      <Link href={href}>
        <span>AMERICAN CATALOG</span>
      </Link>
    </h1>
  );
}
