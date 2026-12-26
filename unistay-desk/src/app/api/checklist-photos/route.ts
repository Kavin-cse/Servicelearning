import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isSameOrigin } from "@/lib/security";
import { publicEnv } from "@/lib/env";
import { uuid } from "@/lib/validation/forms";
import { limitedBody, sanitizeImage } from "@/lib/images";
import { UPLOAD_LIMIT_BYTES } from "@/types/domain";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const reply = (message: string, status: number) =>
    NextResponse.json(
      { message },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  if (!isSameOrigin(request.headers.get("origin"), publicEnv().siteUrl))
    return reply("Invalid origin.", 403);
  const client = await supabaseServer();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return reply("Sign in required.", 401);
  const { data: access } = await client.rpc("staff_access_context");
  const p = access?.[0];
  if (!p?.enabled || (p.requires_mfa && p.aal !== "aal2"))
    return reply("Staff access required.", 403);
  try {
    const body = await limitedBody(request, UPLOAD_LIMIT_BYTES + 65536);
    const form = await new Response(body.buffer as ArrayBuffer, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
    const id = uuid.safeParse(form.get("checklist_id"));
    const file = form.get("photo");
    if (!id.success || !(file instanceof File))
      return reply("Select a saved checklist and image.", 400);
    const { data: checklist, error } = await client
      .from("checklists")
      .select("id")
      .eq("id", id.data)
      .maybeSingle();
    if (error || !checklist) return reply("Checklist not found.", 404);
    const bytes = await sanitizeImage(
      Buffer.from(await file.arrayBuffer()),
      file.type,
    );
    const service = supabaseAdmin();
    const path = id.data + "/" + crypto.randomUUID() + ".jpg";
    const { error: uploadError } = await service.storage
      .from("checklist-photos")
      .upload(path, bytes, {
        contentType: "image/jpeg",
        upsert: false,
        cacheControl: "0",
      });
    if (uploadError)
      return reply("Upload failed. Check private Storage configuration.", 500);
    const { error: rowError } = await service.from("checklist_photos").insert({
      checklist_id: id.data,
      storage_path: path,
      mime_type: "image/jpeg",
      byte_size: bytes.length,
      uploaded_by: user.id,
    });
    if (rowError) {
      await service.storage.from("checklist-photos").remove([path]);
      return reply("Photo could not be attached. Retry.", 500);
    }
    return reply("Photo saved privately; metadata removed.", 201);
  } catch {
    return reply(
      "Upload rejected. Use a valid single-frame JPEG, PNG or WebP up to 5 MiB and 20 megapixels.",
      400,
    );
  }
}
