# AMERICAN CATALOG

A members-only photographic journal with invited contributors and ten currently published photographs per contributor, per selected calendar year. An independent Next.js/TypeScript app, plain CSS, and Supabase backend. It uses the same Auth project as OTW by the owner's decision, with separate Catalog data and permissions. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Local development

```sh
cd /Users/haydenmiller/Desktop/Apps/american-catalog
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Open http://127.0.0.1:3004. The personal site uses port 3000; OTW uses 3003. Use Node 24 and the pinned Corepack pnpm version. No additional Python environment or global tooling is needed.

The local `.env.local` has been configured with the owner's authorized shared Supabase credentials and is ignored by Git. Do not overwrite it with the example. On a fresh checkout, copy `.env.example` to `.env.local`, then privately fill in the same project's URL, publishable key, and server-only key, plus Catalog's own `SITE_URL`. Never paste the secret into chat or prefix it with `NEXT_PUBLIC_`. `MAX_IMAGE_MB` can lower the 20 MB ceiling; raising it requires deliberate changes to database/bucket/hosting limits.

```sh
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm start
```

Stop the development server before starting production on the same port. Public environment values are compiled into browser code; rebuild after changing them.

## Shared Supabase setup

1. In **OTW's existing Supabase project**, run `supabase/migrations/202612280001_catalog.sql` and then `supabase/migrations/202612280002_private_catalog.sql` once, in that order in the SQL Editor. The migration adds `catalog_*` objects and two distinct buckets. It does not replace OTW tables or functions. It is an initial migration, not an idempotent reset script. The checked-in OTW test fixture exists solely for coexistence tests; do not apply that fixture to the live project.
2. Keep public signups disabled, email confirmation enabled, and anonymous sign-ins disabled. These Auth settings affect both apps. `supabase/config.toml` documents local settings; it does not remotely change them. Do not overwrite OTW's working Auth configuration with this file.
3. Add `http://127.0.0.1:3004/auth/confirm` to Auth's allowed redirect URLs, retaining OTW's existing URLs. Add the exact production Catalog callback after Vercel assigns its URL. Avoid wildcard preview-domain callbacks. Keep the existing Auth Site URL unless deliberately changing the shared default; each app supplies its own explicit callback.
4. Both default Supabase email links and custom token-hash templates work. If using custom templates, base the link on `{{ .RedirectTo }}`, not a hard-coded OTW URL. For invitations: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=invite`; for magic links: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=magiclink`. The callback supports fragment sessions, PKCE and token-hash links, removes URL credentials, and requires a confirmation click.
5. Email sending is shared. The default provider allows only two emails/hour across the project and restricts recipient addresses. Configure an existing suitable custom SMTP sender in Supabase before inviting friends. No paid service or domain is purchased. See [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) and [SMTP configuration](https://supabase.com/docs/guides/auth/auth-smtp). Rate-limit failures are displayed explicitly rather than claiming a link was sent.

## First administrator and contributors

For your existing OTW Auth account, prepare Catalog administrator membership without another email:

```sh
corepack pnpm bootstrap-admin your-email@example.com --no-email
```

Then sign in at Catalog using that same email and acknowledge the Catalog rules. An existing local session may already be shared across localhost ports. The command requires the server key, matches the Auth account to the invitation's email, and stops once a Catalog administrator profile exists. Do not rerun bootstrap to sign in.

For a new Auth account, omit `--no-email` to send an invitation. The Admin page grants Catalog access to both existing shared Auth users and new users. Existing users receive a sign-in email rather than a duplicate-registration attempt. Catalog membership and username are independent of OTW; inviting or revoking someone in one app does not automatically change the other. A shared Auth account deletion, email change, or project-wide Auth action affects both apps. Do not delete Auth users as an application-level revocation mechanism.

Contributors can edit descriptions, replace images, or correct dates within the same calendar year without another slot. Only the photograph's contributor may delete it, including when the viewer is an administrator. Deletion restores the contributor's slot for that photograph year. Administrators retain invitation and cleanup access.

## Images, cleanup and portability

Choose **Crop** below a photograph when posting or editing. Drag a corner to resize the freeform frame, or drag inside to move it. Keyboard users can tab to the frame/corners and use arrow keys (Shift for larger steps). **Apply crop** previews the result; **Cancel** leaves the previous crop unchanged; **Reset crop** restores the image available when the form opened. Publish or Save changes commits it. Existing photos can be cropped without selecting a replacement or using another annual slot. After saving, re-upload your original to recover removed areas. Cropping requires a browser-readable image; export unsupported HEIC files as JPEG first.

Originals upload privately and are decoded/processed server-side before publication. Metadata-free WebP variants remain private and are served through an authenticated, non-cacheable image route. JPEG, PNG and WebP are tested. HEIC/HEIF depends on available codecs; if conversion fails, export JPEG from Photos. See the architecture document for sizes, limits and orientation handling.

Unused/replaced images are queued durably; failed deletions remain retryable. Use Admin → Clean up unused files, or run:

```sh
corepack pnpm cleanup
```

Run cleanup periodically to remove abandoned uploads if no publication activity triggers a sweep. There is no paid cron job. Private staging originals are not a permanent original-photo archive; contributors should retain their own originals.

Back up Catalog database records **including the occupied-slot publication ledger**, plus the actual processed Storage objects, outside Git. Preserve UUID paths and Auth identity mapping during restore. A database export contains paths, not image bytes. Restoring only the visible feed would lose the slot numbering. Standard image formats, date-only fields, plain descriptions, and versioned SQL keep the content portable.

## Free-tier constraints

Catalog and OTW share the project's storage and egress allowances. Supabase currently lists 1 GB file storage, 500 MB database storage, 5 GB egress plus 5 GB cached egress, two active Free projects, and inactivity pausing. See [Supabase pricing](https://supabase.com/pricing). Monitor actual usage; source photo complexity affects encoded sizes. Three pre-generated sizes avoid paid image transformation services. New Free projects may require a custom sender to edit email templates, but the default template format is supported by this app.

Direct Storage uploads avoid Vercel's standard 4.5 MB function request-body ceiling; processing reads the staged image from Storage server-side. See [Vercel function limits](https://vercel.com/docs/functions/limitations). Hosted image conversion and memory/time limits still require a real deployment check.

## Deployment and links

This is its own Git repository, deployable from its repository root. Create a GitHub repository under your account, add its remote, and push `main`. Import it into a free Vercel project with Next.js, Node 24, the pinned pnpm version, and `corepack pnpm build`. Use the name `american-catalog` if available; no address has been reserved or deployed yet.

Set the shared Supabase URL/key/server secret in Vercel's production environment and set `SITE_URL` to Catalog's assigned Vercel origin. Add its exact callback to the existing Supabase project's redirect allowlist. Do not connect untrusted branch previews to live credentials; a service key can affect both applications. Each frontend remains independently deployable even though the backend account is shared.

After live verification, the personal website and friends' websites can use an ordinary link:

```html
<a href="https://YOUR-CATALOG-PROJECT.vercel.app">AMERICAN CATALOG</a>
```

No personal-site or OTW link has been changed to an unassigned URL.

## Verification and next steps

Local checks cover duplicate usernames, verified invitations and acknowledgement, private-field access, unauthorized uploads, image validation and EXIF/GPS removal, orientation, backdating/year transitions, the tenth/eleventh publication, deletion/replacement/editing, burst requests, month grouping, missing/oversized months, filtering, and coexistence with the OTW schema. Chrome checked actual components at 320/390/768/1280px, 200% text size, keyboard access, aspect ratios and final publication confirmation with synthetic fixtures. Temporary fixture routes are removed before handoff. The unavailable `impeccable` skill was not installed; visual fidelity was reviewed directly.

The live Catalog migration and both buckets have now been verified in the shared project. The first administrator membership was prepared for the existing verified account without sending email. An isolated Chrome session successfully followed a Supabase-generated link through the Catalog callback to the username/onboarding form, then signed out without submitting onboarding choices. This verifies the callback and session, not email delivery. Public signups were still enabled at the time of this check and must be disabled in the shared Auth settings. Still pending: owner completion of onboarding, real uploads and signed Storage token behavior, authenticated image delivery, quota races across multiple Postgres connections, moderation/cleanup in the hosted project, and Vercel deployment. PGlite tests validate actual SQL permissions but do not reproduce Supabase Auth or Storage services. Do not treat local tests as proof of external deployment.

## Navigation and private access
Signed-out visitors see only the AMERICAN CATALOG masthead, linked to sign-in. Active members see Submit; the title returns to the feed; submission is a separate page. Admin remains available directly at `/admin`, without adding it to the main navigation. Catalog records and direct image requests require active, verified membership. The second migration must be applied to protect direct database access; the live image bucket has also been switched to private. Earlier downloaded or cached public images cannot be recalled.

## Entry controls

Owners can right-click an entry (or press and hold on touchscreens) to open Edit and Delete. Administrators can delete only their own photographs. Keyboard users can focus an entry and press Shift+F10; Escape closes the menu. Deletion still requires confirmation. The contributor filter is a native select styled as small, underlined text. Admin is available at `/admin`.

Catalog usernames use 1–32 letters (A–Z, case-insensitively unique). Apply `supabase/migrations/202612290001_letters_only_usernames.sql` after the two earlier migrations to enforce this in Postgres as well as the onboarding form/API. Existing non-letter usernames must be resolved before applying it; the migration does not rename members.

Verified, active administrators can right-click anywhere to open **Invite someone**, which leads to the existing invitation form. Right-clicking posts shows only their Edit/Delete actions; the invitation shortcut is available outside posts. Access is determined by the per-app database role, never a username or email check.

## Visual identity

The masthead and month headings use Space Grotesk; captions and navigation use IBM Plex Sans. Both are loaded through next/font/google and self-hosted with the app. Arial and generic sans-serif are fallbacks. The left-aligned stacked masthead scales up to 104px; Submit and the filter are 16px. Month headings, photo dates, publication numbers, contributor names, descriptions, navigation and forms align to the photograph’s left edge within the centered reading column. Captions sit close to the photographs in subdued monochrome text.

The active masthead stacks AMERICAN, a 6:1 atomic landscape, and CATALOG at the feed’s left edge. Both words use identical 700-weight Space Grotesk with -0.075em tracking. An 80-by-12 fixed lattice changes opacity smoothly to depict sky, distant mountains, and foreground mountains. The reserved landscape slot matches the width of AMERICAN; the text never animates. Animation pauses offscreen and in hidden tabs, displays a static initial landscape for reduced motion, and cleans up on unmount. No animation dependency is used.

Photo credits read “date · username, photograph number”, for example “December 29, 2026 · Hayden, 2”. Display numbers count only surviving photos for the contributor and photograph year, ordered by photograph date, then submission time; they are separate from reusable quota slots. The member’s RLS-protected client reads each complete contributor/year so filtering and pagination do not restart the numbers.

Descriptions are limited to 30 characters on new submissions and edits. Apply `supabase/migrations/202612290003_thirty_character_descriptions.sql` in the shared project SQL Editor to enforce this on direct database writes too. The NOT VALID constraint preserves older descriptions without truncation; editing an older entry requires shortening its description before saving.

Month headings use MM/YY (for example 11/26), retaining the Space Grotesk styling. Upload selection and date controls are left aligned.

Local development navigation redirects localhost/127.0.0.1 aliases to the hostname configured in SITE_URL, so sign-in cookies and callback origins remain consistent. A development-only script runs before hydration, preserving the path, query and fragment. Only the same configured protocol and port are accepted; production and cross-origin POST protections remain strict.

The previous centered Living Topography masthead is saved on `saved-living-topography` (commit `fc70dfe`), with its source retained. The new stacked version is on `stacked-landscape-masthead`. The flag component also remains available as a saved option. The title-only trial is saved at commit `e7cd501`; the preceding flag rendition remains on `saved-atomic-rendition` (commit `50f9e23`).

The previous centered feed layout is saved on `saved-centered-layout` (commit `a7c3f74`); the left-aligned rendition is on `left-aligned-catalog`. Masthead words explicitly remain unbroken, with a block grid anchored to the feed’s left edge.

On the signed-in feed, Submit and the contributor filter form a compact right-aligned pair beside AMERICAN, with a 0.5rem gap; on narrow screens they wrap below. Other pages retain their existing navigation.

The enlarged masthead uses 16vw type capped at 104px; the landscape evolves at three times the original speed, retaining static reduced-motion behavior.

The current wordmark reads An American Catalog, with a small AN above AMERICAN. Signed-in and signed-out mastheads share the same explicit responsive 104px maximum sizing and cannot flex-shrink.

Masthead typography is scoped in masthead.module.css for identical signed-in and signed-out rendering. AN occupies its own grid row. The landscape uses 45% distant-mountain opacity, 100% foreground opacity, and slightly larger atoms for clearer motion.

Apply `supabase/migrations/202612300001_reusable_publication_slots.sql` in the shared Supabase SQL Editor to enable reusable annual slots. It also restores slots for previously deleted photos. Surviving photos keep their numbers; new photos reuse the lowest free number. The limit is ten currently published photos per contributor and photograph year. Captions (date, contributor and description) are centered beneath each photo.

Displayed photograph numbers are consecutive ordinals among currently published photos for each contributor and photograph year, ordered by photograph date, then submission time with ID as tie-breaker. They are independent of reusable database quota slots and feed pagination; deletion closes numbering gaps.

Browser session refresh now runs on every page, including feeds. Confirmation and upload pages share the same persistent browser client, with URL-token handling reserved for the explicit confirmation page. Already signed-in members visiting /sign-in go straight to /submit; no new email is requested. Existing server-side user verification, cookie refresh, and database membership checks remain in force. Local SDK tests cover persistent cookie options, restoring a session in a new client, and refreshing an expired access token. Private browsing, deleted cookies, revoked sessions, and mail-app embedded browsers can still require a new sign-in; this does not establish a new Supabase session lifetime policy.

Apply `supabase/migrations/202701010001_owner_only_photo_deletion.sql` in the shared Supabase SQL Editor. It replaces the administrator deletion exception with contributor-only deletion and a restrictive ownership policy. The API and context menu enforce the same rule. Service-role/database-operator access remains privileged; it is never exposed to signed-in app administrators. The migration is safe to rerun and does not delete photographs or alter quota records.
