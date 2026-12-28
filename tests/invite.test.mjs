import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteContributor } from "../src/lib/invite.ts";
function fake(existing, rateLimited = false) {
  const calls = [];
  const client = {
    auth: {
      admin: {
        async listUsers() {
          return {
            data: {
              users: existing
                ? [{ id: "shared-user", email: "friend@example.test" }]
                : [],
            },
            error: null,
          };
        },
        async inviteUserByEmail() {
          calls.push("invite");
          return { data: { user: { id: "new-user" } }, error: null };
        },
      },
      async signInWithOtp() {
        calls.push("email");
        return {
          error: rateLimited
            ? { status: 429, code: "over_email_send_rate_limit" }
            : null,
        };
      },
    },
    async rpc(name, args) {
      calls.push([name, args.p_user]);
      return { error: null };
    },
    from() {
      return {
        update() {
          return {
            async eq() {
              calls.push("delivery-error");
              return { error: null };
            },
          };
        },
      };
    },
  };
  return { calls, client };
}
test("existing Auth users receive independent Catalog membership without duplicate signup", async () => {
  const s = fake(true);
  await inviteContributor(
    s.client,
    "friend@example.test",
    "invitation",
    "https://example.test/auth/confirm",
  );
  assert.deepEqual(s.calls, [
    ["catalog_bind_invitation", "shared-user"],
    "email",
  ]);
});
test("existing user bootstrap can bind without consuming shared email quota", async () => {
  const s = fake(true);
  await inviteContributor(
    s.client,
    "friend@example.test",
    "invitation",
    "https://example.test/auth/confirm",
    false,
  );
  assert.deepEqual(s.calls, [["catalog_bind_invitation", "shared-user"]]);
});
test("rate-limited invitations report failure and retain their bound membership", async () => {
  const s = fake(true, true);
  await assert.rejects(
    () =>
      inviteContributor(
        s.client,
        "friend@example.test",
        "invitation",
        "https://example.test/auth/confirm",
      ),
    (e) => e.status === 429,
  );
  assert.deepEqual(s.calls, [
    ["catalog_bind_invitation", "shared-user"],
    "email",
    "delivery-error",
  ]);
});
