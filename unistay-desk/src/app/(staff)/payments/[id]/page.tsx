import { notFound } from "next/navigation";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
import { uuid } from "@/lib/validation/forms";
import { PageHeader, Panel, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { voidPaymentAction } from "@/app/actions/finance";
import { ReceiptDownload } from "@/components/receipt";
import { money, dateLabel } from "@/lib/format";
export default async function Payment({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client } = await requireStaff();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const [p, v] = await Promise.all([
    client.from("payments").select("*").eq("id", id).maybeSingle(),
    client.from("payment_voids").select("*").eq("payment_id", id).maybeSingle(),
  ]);
  if (p.error || v.error) throw new Error("Unable to load receipt.");
  if (!p.data) notFound();
  const r = p.data;
  const s = r.receipt_snapshot as Record<string, unknown>;
  const text = (key: string) =>
    typeof s[key] === "string" ? (s[key] as string) : "";
  const location =
    text("room") && text("bed")
      ? text("room") + " / " + text("bed")
      : "Not recorded";
  const recordedBy = text("staff_name") || "Staff ID: " + r.recorded_by;
  return (
    <>
      <Link className="back-link" href={"/rent/" + r.due_id}>
        ← Due details
      </Link>
      <PageHeader
        title={r.receipt_number}
        description="Permanent payment record"
      />
      <Panel title={text("pg_name")}>
        <p>{text("resident_name")}</p>
        <p>Room / bed: {location}</p>
        <p>Recorded by: {recordedBy}</p>
        <h2>{money(r.amount)}</h2>
        <p>
          {dateLabel(r.payment_date)} · {r.mode}
        </p>
        {r.upi_reference && <p>Reference: {r.upi_reference}</p>}
        <p>
          {text("period_start")} to {text("period_end")} (end exclusive)
        </p>
        {v.data && <p className="message error">VOID: {v.data.reason}</p>}
        <ReceiptDownload
          receipt={{
            number: r.receipt_number,
            pg: text("pg_name"),
            resident: text("resident_name"),
            location,
            recordedBy,
            amount: r.amount,
            date: r.payment_date,
            mode: r.mode,
            reference: r.upi_reference,
            period:
              text("period_start") +
              " to " +
              text("period_end") +
              " (end exclusive)",
            voidReason: v.data?.reason ?? null,
          }}
        />
      </Panel>
      {!v.data && (
        <Panel
          title="Void an incorrect payment"
          description="This preserves the original payment and receipt, and reopens its outstanding balance."
        >
          <ActionForm action={voidPaymentAction} submit="Void payment" danger>
            <input type="hidden" name="payment_id" value={id} />
            <Field label="Reason" name="reason">
              <textarea
                id="reason"
                name="reason"
                minLength={3}
                maxLength={500}
                required
              />
            </Field>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
