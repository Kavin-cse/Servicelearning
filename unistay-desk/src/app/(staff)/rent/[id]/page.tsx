import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { uuid } from "@/lib/validation/forms";
import { PageHeader, Panel, Field, Badge } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { recordPaymentAction } from "@/app/actions/finance";
import { todayIST, money, dateLabel } from "@/lib/format";
import { loadAll } from "@/lib/rows";
import { getNavLabel } from "@/lib/navigation-config";
export default async function Due({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client, profile } = await requireStaff();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { data: d, error } = await client
    .from("due_balances")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Unable to load due.");
  if (!d) notFound();
  const payments = await loadAll((a, b) =>
    client
      .from("payments")
      .select("*")
      .eq("due_id", id)
      .order("created_at")
      .order("id")
      .range(a, b),
  );
  const { data: t, error: te } = await client
    .from("tenancies")
    .select("resident_id")
    .eq("id", d.tenancy_id!)
    .single();
  if (te) throw new Error("Unable to load tenancy.");
  const { data: r, error: re } = await client
    .from("residents")
    .select("name")
    .eq("id", t.resident_id)
    .single();
  if (re) throw new Error("Unable to load resident.");
  return (
    <>
      <Link href="/rent" className="back-link">
        ← {getNavLabel("/rent", profile.role)}
      </Link>
      <PageHeader
        title={r.name}
        description={`Billing period ${dateLabel(d.period_start)} to ${dateLabel(d.period_end)} (end exclusive)`}
        action={<Badge value={d.status} />}
      />
      <div className="content-grid">
        <Panel title="Balance">
          <dl className="detail-list">
            <div>
              <dt>Billed</dt>
              <dd>{money(d.amount ?? 0)}</dd>
            </div>
            <div>
              <dt>Received</dt>
              <dd>{money(d.paid_amount ?? 0)}</dd>
            </div>
            <div>
              <dt>Pending</dt>
              <dd>{money(d.pending_amount ?? 0)}</dd>
            </div>
            <div>
              <dt>Due on</dt>
              <dd>{dateLabel(d.due_date)}</dd>
            </div>
          </dl>
          <Link className="text-link" href={"/stays/" + d.tenancy_id}>
            Tenancy, deposit and checklists →
          </Link>
        </Panel>
        <Panel title="Record payment">
          {(d.pending_amount ?? 0) > 0 ? (
            <ActionForm
              action={recordPaymentAction}
              submit="Record and issue receipt"
            >
              <input type="hidden" name="due_id" value={id} />
              <input
                type="hidden"
                name="request_id"
                value={crypto.randomUUID()}
              />
              <Field label="Amount (INR)" name="amount">
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={d.pending_amount!}
                  required
                />
              </Field>
              <Field label="Payment date" name="payment_date">
                <input
                  id="payment_date"
                  name="payment_date"
                  type="date"
                  max={todayIST()}
                  defaultValue={todayIST()}
                  required
                />
              </Field>
              <Field label="Mode" name="mode">
                <select id="mode" name="mode">
                  <option>UPI</option>
                  <option value="cash">Cash</option>
                </select>
              </Field>
              <Field
                label="UPI reference (optional; leave blank for cash)"
                name="upi_reference"
              >
                <input
                  id="upi_reference"
                  name="upi_reference"
                  maxLength={150}
                />
              </Field>
              <p className="hint">
                Payments cannot be edited. Staff can void a mistake with a
                reason.
              </p>
            </ActionForm>
          ) : (
            <p>Fully paid.</p>
          )}
        </Panel>
      </div>
      <Panel title="Receipts, including any voided payments">
        {payments.map((p) => (
          <p key={p.id}>
            <Link className="text-link" href={"/payments/" + p.id}>
              {p.receipt_number}
            </Link>{" "}
            · {money(p.amount)} · {dateLabel(p.payment_date)}
          </p>
        ))}
        {!payments.length && <p className="muted">No payments recorded.</p>}
      </Panel>
    </>
  );
}
