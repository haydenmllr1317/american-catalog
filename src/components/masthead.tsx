import Link from "next/link";
import LivingTopography from "./living-topography";
export default function Masthead({ href = "/" }: { href?: string }) {
  return (
    <h1 className="masthead">
      <Link href={href}>
        <LivingTopography />
        <span>AMERICAN CATALOG</span>
      </Link>
    </h1>
  );
}
