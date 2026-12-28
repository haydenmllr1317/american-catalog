import type { SupabaseClient } from "@supabase/supabase-js";
import { InputError } from "./validation.ts";
// Existing shared Auth users need Catalog membership, not another Auth user.
export async function inviteContributor(
  service: SupabaseClient,
  address: string,
  invitation: string,
  redirectTo: string,
  sendEmail = true,
) {
  let existing: { id: string; email?: string } | undefined;
  for (let page = 1; ; page++) {
    const { data, error } = await service.auth.admin.listUsers({
      page,
      perPage: 250,
    });
    if (error) throw new Error("Unable to inspect existing accounts");
    existing = data.users.find(
      (user) => user.email?.toLowerCase() === address.toLowerCase(),
    );
    if (existing || data.users.length < 250) break;
  }
  if (existing) {
    const { error } = await service.rpc("catalog_bind_invitation", {
      p_invitation: invitation,
      p_user: existing.id,
    });
    if (error) throw new Error("Unable to bind Catalog invitation");
    if (!sendEmail) return;
    const { error: sendError } = await service.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
    });
    if (sendError) {
      await service
        .from("catalog_invitations")
        .update({ delivery_error: sendError.code ?? "delivery_failed" })
        .eq("id", invitation);
      throw new InputError(
        sendError.status === 429
          ? "Catalog access was granted, but email sending is rate-limited. Sign in after the limit resets."
          : "Catalog access was granted, but its email could not be sent.",
        sendError.status === 429 ? 429 : 502,
      );
    }
  } else {
    if (!sendEmail)
      throw new InputError(
        "This email does not have an existing shared account. Send an invitation first.",
      );
    const { data, error } = await service.auth.admin.inviteUserByEmail(
      address,
      { redirectTo },
    );
    if (error || !data.user) {
      await service
        .from("catalog_invitations")
        .update({ delivery_error: error?.code ?? "delivery_failed" })
        .eq("id", invitation);
      throw new InputError(
        error?.status === 429
          ? "Email sending is rate-limited. Please retry later."
          : "The invitation email could not be sent.",
        error?.status === 429 ? 429 : 502,
      );
    }
    const { error: bindError } = await service.rpc("catalog_bind_invitation", {
      p_invitation: invitation,
      p_user: data.user.id,
    });
    if (bindError)
      throw new Error("Invitation sent, but Catalog binding failed");
  }
}
