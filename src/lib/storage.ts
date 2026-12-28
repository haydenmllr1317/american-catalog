import type { SupabaseClient } from "@supabase/supabase-js";
import { InputError } from "./validation.ts";
import { maxImageBytes, processImage, IMAGE_SIZES } from "./images.ts";
export async function queueDeletion(client: SupabaseClient, path: string) {
  const { error } = await client
    .from("catalog_file_deletions")
    .upsert({ path }, { onConflict: "path", ignoreDuplicates: true });
  if (error) throw new Error("Unable to record file cleanup");
}
export async function publishUpload(
  client: SupabaseClient,
  owner: string,
  id: string,
) {
  const { data: upload, error } = await client
    .from("catalog_image_uploads")
    .update({ status: "processing" })
    .eq("id", id)
    .eq("owner_id", owner)
    .eq("status", "pending")
    .select("path,expected_size")
    .maybeSingle();
  if (error || !upload)
    throw new InputError(
      "This upload is unavailable or has already been used.",
      409,
    );
  try {
    const { data: file, error: downloadError } = await client.storage
      .from("catalog-pending-images")
      .download(`${upload.path}/original`);
    if (downloadError || !file)
      throw new InputError(
        "The image upload is incomplete. Please choose the file again.",
      );
    if (file.size > maxImageBytes())
      throw new InputError("The uploaded image exceeds the size limit.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const processed = await processImage(bytes, upload.expected_size);
    for (const variant of processed.variants) {
      const { error: publishError } = await client.storage
        .from("catalog-photographs")
        .upload(`${upload.path}/${variant.size}.webp`, variant.bytes, {
          contentType: "image/webp",
          upsert: false,
          cacheControl: "31536000",
        });
      if (publishError)
        throw new Error("Unable to publish the processed image");
    }
    const { error: readyError } = await client
      .from("catalog_image_uploads")
      .update({
        status: "validated",
        width: processed.width,
        height: processed.height,
      })
      .eq("id", id)
      .eq("status", "processing");
    if (readyError) throw new Error("Unable to finalize the image");
    // The periodic/manual sweep also removes staging files if this call fails.
    await client.storage
      .from("catalog-pending-images")
      .remove([`${upload.path}/original`]);
    return upload.path as string;
  } catch (error) {
    await client
      .from("catalog_image_uploads")
      .update({ status: "failed" })
      .eq("id", id)
      .eq("status", "processing");
    await queueDeletion(client, upload.path);
    throw error;
  }
}
export async function cleanupFiles(client: SupabaseClient) {
  // Expired tokens cannot create a new file after this 24-hour grace period.
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: stale, error: staleError } = await client
    .from("catalog_image_uploads")
    .select("path")
    .in("status", ["pending", "processing", "validated", "failed"])
    .lt("created_at", cutoff)
    .order("created_at")
    .limit(100);
  if (staleError) throw new Error("Unable to inspect expired uploads");
  for (const row of stale ?? []) await queueDeletion(client, row.path);
  const { data: queue, error } = await client
    .from("catalog_file_deletions")
    .select("path")
    .order("created_at")
    .limit(100);
  if (error) throw new Error("Unable to inspect file cleanup");
  let removed = 0,
    failed = 0;
  for (const { path } of queue ?? []) {
    // Claim unfinished uploads before checking references so they cannot be
    // attached between the reference check and the Storage deletion. The
    // submission trigger locks this same row before attaching it.
    const { error: claimError } = await client
      .from("catalog_image_uploads")
      .update({ status: "failed" })
      .eq("path", path)
      .in("status", ["pending", "processing", "validated"]);
    if (claimError) {
      failed++;
      continue;
    }
    const { data: references, error: readError } = await client
      .from("catalog_submissions")
      .select("id")
      .eq("image_path", path)
      .limit(1);
    if (readError) {
      failed++;
      continue;
    }
    if (references?.length) {
      await client.from("catalog_file_deletions").delete().eq("path", path);
      continue;
    }
    const results = await Promise.all([
      client.storage
        .from("catalog-pending-images")
        .remove([`${path}/original`]),
      client.storage
        .from("catalog-photographs")
        .remove(IMAGE_SIZES.map((size) => `${path}/${size}.webp`)),
    ]);
    if (results.some((result) => result.error)) {
      failed++;
      continue;
    }
    const { error: metadataError } = await client
      .from("catalog_image_uploads")
      .delete()
      .eq("path", path);
    if (metadataError) {
      failed++;
      continue;
    }
    const { error: queueError } = await client
      .from("catalog_file_deletions")
      .delete()
      .eq("path", path);
    if (queueError) {
      failed++;
      continue;
    }
    removed++;
  }
  // Successfully attached files may still have a staging copy after a network failure.
  const { data: attached } = await client
    .from("catalog_image_uploads")
    .select("path")
    .eq("status", "attached")
    .lt("created_at", cutoff)
    .limit(100);
  if (attached?.length)
    await client.storage
      .from("catalog-pending-images")
      .remove(attached.map((row) => `${row.path}/original`));
  return { removed, failed };
}
