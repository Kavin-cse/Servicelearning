import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { month } from "@/lib/finance";
import { reportSchema } from "@/lib/reports";
import { buildWorkbook } from "@/lib/workbook";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const errorHeaders = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const client = await supabaseServer();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return NextResponse.json(
      { message: "Sign in required" },
      { status: 401, headers: errorHeaders },
    );
  const { data: access } = await client.rpc("staff_access_context");
  const p = access?.[0];
  if (!p?.enabled || (p.requires_mfa && p.aal !== "aal2"))
    return NextResponse.json(
      { message: "Staff access required" },
      { status: 403, headers: errorHeaders },
    );
  const m = month.safeParse(new URL(request.url).searchParams.get("month"));
  if (!m.success)
    return NextResponse.json(
      { message: "Invalid month" },
      { status: 400, headers: errorHeaders },
    );
  const { data, error } = await client.rpc("monthly_report", {
    p_month: m.data + "-01",
  });
  if (error)
    return NextResponse.json(
      { message: "Report unavailable" },
      { status: 503, headers: errorHeaders },
    );
  const bytes = await buildWorkbook(reportSchema.parse(data));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="UniStay-${m.data}.xlsx"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
