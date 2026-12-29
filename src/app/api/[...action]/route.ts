import { inviteContributor } from "../../../lib/invite";
import { NextResponse, type NextRequest } from "next/server";
import {
  adminBackend,
  requireMember,
  siteUrl,
  userBackend,
  viewer,
} from "../../../lib/backend";
import {
  InputError,
  checkOrigin,
  email,
  photoDescription,
  username,
  uuid,
} from "../../../lib/validation";
import { uploadMetadata } from "../../../lib/images";
import { photoDate } from "../../../lib/calendar";
import {
  cleanupFiles,
  publishUpload,
  queueDeletion,
} from "../../../lib/storage";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string[] }> };
async function body(request: NextRequest): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new InputError("Missing request.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 131072) {
      await reader.cancel();
      throw new InputError("This request is too large.", 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error();
    return value;
  } catch {
    throw new InputError("Invalid request.");
  }
}
function databaseError(error: { code?: string } | null, message: string) {
  if (error)
    throw new InputError(
      error.code === "23505"
        ? "That value is already in use. Please choose another."
        : message,
      error.code === "42501" ? 403 : 400,
    );
}
async function handle(request: NextRequest, context: Context) {
  try {
    checkOrigin(request.headers.get("origin"), siteUrl());
    const path = (await context.params).action.join("/");
    const input = await body(request);
    const method = request.method;
    if (method === "POST" && path === "auth/sign-in") {
      const address = email(input.email);
      const client = await userBackend();
      const { error } = await client.auth.signInWithOtp({
        email: address,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${siteUrl()}/auth/confirm`,
        },
      });
      if (error) {
        console.error("Sign-in email request:", error.code ?? "delivery error");
        if (error.status === 429) {
          return NextResponse.json(
            {
              error:
                "Email sending is temporarily rate-limited. Please wait before trying again; repeated requests will not send a link.",
            },
            { status: 429 },
          );
        }
        if (!error.status || error.status >= 500) {
          return NextResponse.json(
            {
              error:
                "The sign-in email could not be sent. Please try again later.",
            },
            { status: 503 },
          );
        }
        // Keep account-existence and invitation errors indistinguishable.
      }
      return NextResponse.json({
        message: "If this address is invited, a sign-in link is on its way.",
      });
    }
    if (method === "POST" && path === "auth/sign-out") {
      const client = await userBackend();
      await client.auth.signOut({ scope: "local" });
      return NextResponse.json({ redirect: "/" });
    }
    if (method === "POST" && path === "onboarding") {
      const actor = await viewer();
      if (!actor?.verified)
        throw new InputError("Please verify your invitation email first.", 403);
      const client = await userBackend();
      const { error } = await client.rpc("catalog_complete_profile", {
        p_username: username(input.username),
        p_acknowledged: input.acknowledged === "on",
      });
      if (error?.code === "23505")
        throw new InputError(
          "That username is already taken, including different capitalization.",
          409,
        );
      databaseError(
        error,
        "This account cannot be activated. Check your invitation.",
      );
      return NextResponse.json({ redirect: "/" });
    }
    if (method === "POST" && path === "allowance") {
      await requireMember();
      const year = Number(input.year);
      if (!Number.isInteger(year) || year < 1 || year > 9999)
        throw new InputError("Invalid year.");
      const client = await userBackend();
      const { data, error } = await client.rpc("catalog_my_allowance", {
        p_year: year,
      });
      databaseError(error, "Could not load allowance.");
      return NextResponse.json({ remaining: data });
    }
    if (method === "POST" && path === "uploads") {
      await requireMember();
      const size = uploadMetadata(input.name, input.type, input.size);
      const client = await userBackend();
      const { data: rawUpload, error } = await client
        .rpc("catalog_reserve_image_upload", { p_size: size })
        .single();
      databaseError(
        error,
        "Too many unfinished uploads or upload access is unavailable.",
      );
      const data = rawUpload as { id: string; path: string };
      const service = adminBackend();
      const { data: signed, error: signError } = await service.storage
        .from("catalog-pending-images")
        .createSignedUploadUrl(`${data.path}/original`, { upsert: false });
      if (signError || !signed) {
        await service
          .from("catalog_image_uploads")
          .update({ status: "failed" })
          .eq("id", data.id);
        throw new InputError(
          "Could not start the image upload. Please try again.",
          503,
        );
      }
      return NextResponse.json({
        id: data.id,
        path: `${data.path}/original`,
        token: signed.token,
      });
    }
    if (path === "submissions" || path.startsWith("submissions/")) {
      const actor = await requireMember();
      const client = await userBackend();
      const id =
        path === "submissions" ? null : uuid(path.slice("submissions/".length));
      if (
        (method === "POST" && id) ||
        (method !== "POST" && !id) ||
        !["POST", "PATCH", "DELETE"].includes(method)
      )
        throw new InputError("Not found.", 404);
      let existing: {
        contributor_id: string;
        image_path: string;
        updated_at: string;
        photo_date: string;
      } | null = null;
      if (id) {
        const { data, error } = await client
          .from("catalog_submissions")
          .select("contributor_id,image_path,updated_at,photo_date")
          .eq("id", id)
          .maybeSingle();
        if (error || !data) throw new InputError("Photograph not found.", 404);
        existing = data;
      }
      if (
        existing &&
        existing.contributor_id !== actor.id &&
        !(method === "DELETE" && actor.profile?.role === "admin")
      )
        throw new InputError("You can edit only your own photographs.", 403);
      if (method === "DELETE") {
        const { error } = await client
          .from("catalog_submissions")
          .delete()
          .eq("id", id!);
        databaseError(error, "Could not delete the photograph.");
        try {
          await cleanupFiles(adminBackend());
        } catch {
          console.error("Image cleanup deferred");
        }
        return NextResponse.json({ redirect: "/?removed=1" });
      }
      const date = photoDate(input.photoDate),
        description = photoDescription(input.description);
      if (existing && existing.photo_date.slice(0, 4) !== date.slice(0, 4))
        throw new InputError(
          "Published photographs cannot move to another year.",
        );
      if (!existing && input.confirmed !== true)
        throw new InputError("Confirm the annual allowance before publishing.");
      const uploadId = input.uploadId ? uuid(input.uploadId, "Upload") : null;
      if (!existing && !uploadId) throw new InputError("Choose a photograph.");
      let newPath: string | null = null;
      try {
        if (uploadId)
          newPath = await publishUpload(adminBackend(), actor.id, uploadId);
        const fields = {
          photo_date: date,
          description,
          image_path: newPath ?? existing!.image_path,
        };
        if (id) {
          if (input.updatedAt !== existing!.updated_at)
            throw new InputError(
              "This entry changed. Reload before saving.",
              409,
            );
          const { data, error } = await client
            .from("catalog_submissions")
            .update(fields)
            .eq("id", id)
            .eq("updated_at", existing!.updated_at)
            .select("id")
            .maybeSingle();
          databaseError(error, "Could not update the photograph.");
          if (!data)
            throw new InputError(
              "This entry changed. Reload before saving.",
              409,
            );
        } else {
          const { error } = await client
            .from("catalog_submissions")
            .insert({ ...fields, contributor_id: actor.id });
          if (error?.code === "P0001")
            throw new InputError(
              "All ten photographs for this year have already been published.",
              409,
            );
          databaseError(error, "Could not publish the photograph.");
        }
      } catch (error) {
        if (newPath) await queueDeletion(adminBackend(), newPath);
        throw error;
      } finally {
        try {
          await cleanupFiles(adminBackend());
        } catch {
          console.error("Image cleanup deferred");
        }
      }
      const { data: remaining } = await client.rpc("catalog_my_allowance", {
        p_year: Number(date.slice(0, 4)),
      });
      return NextResponse.json({
        redirect: `/?saved=1&year=${date.slice(0, 4)}&remaining=${remaining ?? ""}`,
      });
    }
    if (path.startsWith("admin/") && method === "POST") {
      await requireMember(true);
      const client = await userBackend();
      if (path === "admin/invite") {
        const address = email(input.email);
        const { data: invitation, error } = await client.rpc(
          "catalog_create_invitation",
          { p_email: address },
        );
        databaseError(
          error,
          "This person has already joined, or the invitation could not be created.",
        );
        await inviteContributor(
          adminBackend(),
          address,
          invitation,
          `${siteUrl()}/auth/confirm`,
        );
        return NextResponse.json({
          message: "Invitation sent.",
          refresh: true,
        });
      }
      if (path === "admin/revoke") {
        const { error } = await client.rpc("catalog_revoke_contributor", {
          p_user: uuid(input.userId),
        });
        databaseError(error, "This account cannot be revoked.");
        return NextResponse.json({
          message: "Posting access revoked.",
          refresh: true,
        });
      }
      if (path === "admin/cleanup") {
        const result = await cleanupFiles(adminBackend());
        return NextResponse.json({
          message: `Removed ${result.removed} unused files.${result.failed ? " Some files could not be removed; retry later." : ""}`,
        });
      }
    }
    throw new InputError("Not found.", 404);
  } catch (error) {
    if (error instanceof InputError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    console.error(
      "Catalog request failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return NextResponse.json(
      { error: "The request could not be completed. Please try again." },
      { status: 500 },
    );
  }
}
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
