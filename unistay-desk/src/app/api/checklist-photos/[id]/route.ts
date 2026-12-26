import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { uuid } from "@/lib/validation/forms";
import { SIGNED_URL_LIFETIME_SECONDS } from "@/types/domain";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
  };
  const id = uuid.safeParse((await params).id);
  if (!id.success)
    return NextResponse.json(
      { message: "Not found" },
      { status: 404, headers },
    );
  const client = await supabaseServer();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return NextResponse.json(
      { message: "Sign in required" },
      { status: 401, headers },
    );
  const { data: access } = await client.rpc("staff_access_context");
  const p = access?.[0];
  if (!p?.enabled || (p.requires_mfa && p.aal !== "aal2"))
    return NextResponse.json(
      { message: "Staff access required" },
      { status: 403, headers },
    );
  const { data: photo, error } = await client
    .from("checklist_photos")
    .select("storage_path")
    .eq("id", id.data)
    .maybeSingle();
  if (error || !photo)
    return NextResponse.json(
      { message: "Not found" },
      { status: 404, headers },
    );
  const { data, error: signError } = await supabaseAdmin()
    .storage.from("checklist-photos")
    .createSignedUrl(photo.storage_path, SIGNED_URL_LIFETIME_SECONDS);
  if (signError)
    return NextResponse.json(
      { message: "Photo unavailable" },
      { status: 503, headers },
    );
  return NextResponse.redirect(data.signedUrl, { status: 302, headers });
}
