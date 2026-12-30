import Link from "next/link";
import styles from "./masthead.module.css";
import AtomicLandscape from "./atomic-landscape";
export default function Masthead({ href = "/" }: { href?: string }) {
  return (
    <h1 className={`masthead ${styles.title}`}>
      <Link href={href} aria-label="An American Catalog">
        <span className={`masthead-article ${styles.article}`} aria-hidden="true">AN</span>
        <span className="masthead-word" aria-hidden="true">AMERICAN</span>
        <AtomicLandscape />
        <span className="masthead-word" aria-hidden="true">CATALOG</span>
      </Link>
    </h1>
  );
}
