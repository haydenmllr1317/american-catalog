# AMERICAN CATALOG

A public photographic journal with invited contributors and ten permanent publication slots per contributor, per selected calendar year. An independent Next.js/TypeScript app, plain CSS, and Supabase backend. It uses the same Auth project as OTW by the owner's decision, with separate Catalog data and permissions. See [ARCHITECTURE.md](ARCHITECTURE.md).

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

1. In **OTW's existing Supabase project**, run `supabase/migrations/202612280001_catalog.sql` once in the SQL Editor. The migration adds `catalog_*` objects and two distinct buckets. It does not replace OTW tables or functions. It is an initial migration, not an idempotent reset script. The checked-in OTW test fixture exists solely for coexistence tests; do not apply that fixture to the live project.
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

Contributors can edit descriptions, replace images, or correct dates within the same calendar year without another slot. Deletion does not refund a slot. Admins can view annual publication counts and remove any photograph, but the ordinary moderation interface does not rewrite quotas or move publication years.

## Images, cleanup and portability

Originals upload privately and are decoded/processed server-side before publication. Only metadata-free WebP variants are public. JPEG, PNG and WebP are tested. HEIC/HEIF depends on available codecs; if conversion fails, export JPEG from Photos. See the architecture document for sizes, limits and orientation handling.

Unused/replaced images are queued durably; failed deletions remain retryable. Use Admin → Clean up unused files, or run:

```sh
corepack pnpm cleanup
```

Run cleanup periodically to remove abandoned uploads if no publication activity triggers a sweep. There is no paid cron job. Private staging originals are not a permanent original-photo archive; contributors should retain their own originals.

Back up Catalog database records **including the permanent publication ledger**, plus the actual processed Storage objects, outside Git. Preserve UUID paths and Auth identity mapping during restore. A database export contains paths, not image bytes. Restoring only the visible feed would lose the historical quota record. Standard image formats, date-only fields, plain descriptions, and versioned SQL keep the content portable.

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

Still pending until the live Catalog migration is applied: actual Catalog onboarding and uploads, signed Storage token behavior, public delivery, quota races across multiple Postgres connections, moderation/cleanup in the hosted project, and Vercel deployment. PGlite tests validate actual SQL permissions but do not reproduce Supabase Auth or Storage services. Do not treat local tests as proof of external deployment.
