/* eslint-disable @next/next/no-img-element -- Pre-generated responsive files avoid paid image transformations. */
import { imageUrl } from "../lib/backend";
import type { Submission } from "../lib/types";
export default function Photograph({
  entry,
  first = false,
  publicationSlot,
}: {
  entry: Submission;
  first?: boolean;
  publicationSlot?: number;
}) {
  return (
    <figure className="photograph">
      <img
        src={imageUrl(entry.image_path, 1280)}
        srcSet={[640, 1280, 2400]
          .map(
            (size) =>
              `${imageUrl(entry.image_path, size)} ${Math.round(entry.width * Math.min(1, size / Math.max(entry.width, entry.height)))}w`,
          )
          .filter(
            (value, index, all) =>
              all.findIndex(
                (v) => v.split(" ").at(-1) === value.split(" ").at(-1),
              ) === index,
          )
          .join(", ")}
        sizes="(max-width: 800px) calc(100vw - 32px), 760px"
        width={entry.width}
        height={entry.height}
        loading={first ? "eager" : "lazy"}
        decoding="async"
        alt={entry.description}
      />
      <figcaption style={{ width: "100%", textAlign: "center" }}>
        <p className="byline" style={{ textAlign: "center" }}>
          <time dateTime={entry.photo_date}>
            {new Intl.DateTimeFormat("en", {
              dateStyle: "long",
              timeZone: "UTC",
            }).format(new Date(entry.photo_date + "T12:00:00Z"))}
          </time>{" "}
          · {entry.contributor.username}
          {publicationSlot !== undefined && `, ${publicationSlot}`}
        </p>
        <p className="photo-description" style={{ textAlign: "center" }}>{entry.description}</p>
      </figcaption>
    </figure>
  );
}
