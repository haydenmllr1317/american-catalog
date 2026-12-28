import { inviteContributor } from "../src/lib/invite.ts";
import { createClient } from "@supabase/supabase-js";
import { email } from "../src/lib/validation.ts";
const address = email(process.argv[2]);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.SUPABASE_SERVICE_ROLE_KEY,
  site = process.env.SITE_URL;
if (!url || !key || !site)
  throw new Error(
    "Set the Supabase URL, server-only key, and SITE_URL in .env.local first.",
  );
const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: invitation, error } = await client.rpc(
  "catalog_prepare_first_admin",
  {
    p_email: address,
  },
);
if (error) throw new Error(error.message);
await inviteContributor(
  client,
  address,
  invitation,
  `${site.replace(/\/$/, "")}/auth/confirm`,
  !process.argv.includes("--no-email"),
);
console.log(
  process.argv.includes("--no-email")
    ? "Catalog administrator membership prepared for the existing account. Sign in and complete Catalog onboarding."
    : "Catalog administrator invitation sent. Open the email and complete onboarding.",
);
