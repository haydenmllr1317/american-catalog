import { NextResponse } from "next/server";
import {
  adminBackend,
  requireMember,
  userBackend,
} from "../../../../../lib/backend";
import { InputError, uuid } from "../../../../../lib/validation";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(
  _request: Request,
  {
    params,
  }: { params: Promise<{ owner: string; upload: string; size: string }> },
) {
  try {
    await requireMember();
    const { owner, upload, size } = await params;
    uuid(owner);
    uuid(upload);
    if (!["640", "1280", "2400"].includes(size))
      return new NextResponse(null, { status: 404, headers });
    const path = `${owner}/${upload}`;
    const client = await userBackend();
    const { data: entry, error } = await client
      .from("catalog_submissions")
      .select("id")
      .eq("image_path", path)
      .maybeSingle();
    if (error || !entry)
      return new NextResponse(null, { status: 404, headers });
    const { data: file, error: downloadError } = await adminBackend()
      .storage.from("catalog-photographs")
      .download(`${path}/${size}.webp`);
    if (downloadError || !file)
      return new NextResponse(null, { status: 404, headers });
    return new NextResponse(file, {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch (error) {
    return new NextResponse(null, {
      status: error instanceof InputError ? error.status : 500,
      headers,
    });
  }
}
