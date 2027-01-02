# Architecture

AMERICAN CATALOG is an independent Next.js app and Git repository. The owner chose to share the existing OTW Supabase project because the account's two Free project slots are occupied. No new Supabase project, shared source package, Python environment, or paid service is required.

## Boundaries

- Shared: Supabase Auth identities, email provider/rate limits, project storage/bandwidth allowances, server credential scope.
- Separate: Vercel deployment, application source, public identity, contributor invitations/profiles/roles, publication ledger, photographs and upload lifecycle.
- All application tables and public RPCs use `catalog_`; internal functions use `catalog_private`. Buckets are `catalog-pending-images` (private) and `catalog-photographs` (private processed images). Index names are prefixed too. No OTW schema objects are replaced.
- Existing Auth users are bound to a Catalog invitation instead of being registered again. Email verification remains required. Catalog onboarding requires a unique username and explicit acknowledgement of member-only photographs and the annual quota. An OTW membership alone does not grant Catalog write access.
- Each deployment passes its own exact `/auth/confirm` callback. Shared Auth does not provide automatic cross-domain browser sign-in. Local applications on the same hostname share project auth cookies because browser cookies are not port-specific. Membership checks still apply per app.
- A service key is privileged across the shared project. Keep it server-only, use separate deployment configuration, and never expose it to a browser. Separate application policies are not isolation from an operator holding that key.

## Publication transaction

A before-insert trigger serializes allocation with a transaction-scoped advisory lock keyed by contributor and photograph year. It inserts an occupied-slot ledger row with a slot between 1 and 10; a unique contributor/year/slot constraint is an additional enforcement boundary. Deletion takes the same advisory lock and removes that ledger row in the same transaction. Allocation uses the lowest free slot. The reusable-slots migration removes orphan ledger rows from historical deletions; surviving photos keep their numbers. Users cannot write the ledger or supply identity/timestamp/dimension fields directly. Published dates may change within the same year; cross-year moves are rejected. Invalid images or rejected transactions do not consume a slot.

The selected date is a Postgres `date`. Future-date validation uses America/Denver in both database and application. Changing this convention requires changing both. Descriptions are plain text rendered through React escaping, with preserved line breaks; HTML is never interpreted.

## Image lifecycle

Posting and editing offer an optional inline, freeform crop with pointer and keyboard controls. The browser renders the selected area to a metadata-free WebP (PNG fallback), bounded by 2400 pixels, then uses the existing signed upload and server validation/replacement pipeline. Uncropped uploads retain the original processing path. Cropping an existing entry uses its private 2400-pixel processed image; it does not retrieve an original or bypass membership checks. Apply previews the crop; only publishing/saving persists it. Cancel preserves the previous selection and Reset restores the source available when the form opened. After saving, removed areas require re-uploading the contributor's original. No crop metadata, database migration, or new dependency is needed. Browser-decodable images up to 60 megapixels can be cropped; unsupported previews retain the existing uncropped upload path.

Authorized members receive a path-specific signed token for a maximum 20 MB private upload. Next.js receives metadata only, avoiding the standard function request-body limit. The server verifies actual bytes/size, decodes with a 60-megapixel safety ceiling, rejects unsupported/animated input, auto-orients, converts to sRGB, and encodes WebP variants bounded by 640, 1280, and 2400 pixels on the longest edge. Sharp strips EXIF/GPS and other source metadata by default; originals are removed from staging after processing.

Paths are unique and upserts are disabled. Database attachment requires server-validated ownership and takes dimensions from the validated upload record. Images are delivered through a same-origin, non-cacheable `/media` route that verifies active membership and a published database record on every request. No public or bearer signed image URLs are exposed. The feed uses actual responsive widths, lazy image loading after the first image, and explicit dimensions to reserve aspect ratio. No paid Storage transforms or Vercel image optimization is used.

Replaced/deleted images enter a durable cleanup queue transactionally. Each mutation attempts cleanup; failures remain for retry. The manual administrator action and CLI sweep abandoned uploads after 24 hours, longer than signed-token validity. No scheduler is provisioned. Public cached copies cannot be recalled by deleting an origin object.

HEIC/HEIF conversion is accepted only when the installed Sharp/libvips decoder can decode that particular file. It is not guaranteed on Vercel's standard binaries. Unsupported HEIC receives an explicit JPEG-export instruction. Native browser previews may likewise be unavailable for HEIC. JPEG, PNG, and WebP are the tested portable path.

## Feed queries

Retrieve month counts filtered by contributor, batch the aggregate rows, and greedily pack whole months into pages targeting ten photographs. Oversized months receive a complete page. Query only the selected page's date range, with the same contributor filter and date/upload-time/UUID ordering. Batch current-page rows to accommodate the backend response cap. No image bytes are fetched to calculate pagination. Separate count/record requests can reflect a concurrent publication at slightly different instants; refreshing reconciles the feed.

## Validation limits

The tests apply the actual Catalog migration after a snapshot of OTW's schema in PGlite. They verify permissions, slot permanence, date boundaries, and coexistence. Burst requests are tested, but PGlite queues statements: true multi-connection concurrency remains a hosted Postgres validation step. The SQL lock and unique constraint enforce that boundary. Live Auth/Storage, email delivery and Vercel deployment must be tested after the migration is applied to the shared project.

## Privacy change
The second migration removes anonymous SELECT grants and aggregate access and adds restrictive membership read policies. The storage bucket is private. The signed-out landing page contains only the linked title; authenticated members see Submit and use the title to return to the feed. OTW retains public reading. Previously downloaded public copies cannot be recalled. Apply both migrations in order on fresh installations.

## Photograph deletion
Only active, verified contributors may delete their own photographs. Administrators are subject to the same ownership requirement. Both a permissive owner policy and a restrictive owner policy enforce this for authenticated database callers, independently of the UI and API. Operator/service-role credentials retain their normal privileged scope and are never browser credentials. Deletion still queues image cleanup and releases the annual slot transactionally.
