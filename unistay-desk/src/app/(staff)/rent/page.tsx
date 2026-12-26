import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
import { PageHeader, Panel, Badge, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { generateDuesAction } from "@/app/actions/finance";
import { month, monthBounds } from "@/lib/finance";
import { todayIST, money, dateLabel } from "@/lib/format";
import { loadAll } from "@/lib/rows";
import { getNavLabel } from "@/lib/navigation-config";
export default async function Rent({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; status?: string; floor?: string }>;
}) {
  const { client, profile } = await requireStaff();
  const q = await searchParams;
  const selected = month.safeParse(q.month).success
    ? q.month!
    : todayIST().slice(0, 7);
  const { start, end } = monthBounds(selected);
  const floor =
    typeof q.floor === "string" && /^[1-6]$/.test(q.floor)
      ? Number(q.floor)
      : null;
  const statuses = ["pending", "partial", "paid", "overdue"];
  const status = q.status && statuses.includes(q.status) ? q.status : "";
  const dues = await loadAll((from, to) => {
    let query = client
      .from("rent_directory")
      .select("*")
      .gte("period_start", start)
      .lt("period_start", end);
    if (floor) query = query.eq("floor", floor);
    if (status) query = query.eq("status", status);
    return query.order("due_date").order("id").range(from, to);
  });
  return (
    <>
      <PageHeader
        title={getNavLabel("/rent", profile.role)}
        description="Monthly dues, part payments and permanent receipts."
      />
      <form className="filters">
        <Field label="Billing month" name="month">
          <input id="month" name="month" type="month" defaultValue={selected} />
        </Field>
        <Field label="Floor" name="floor">
          <select id="floor" name="floor" defaultValue={floor ?? ""}>
            <option value="">All floors</option>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status" name="status">
          <select id="status" name="status" defaultValue={status}>
            <option value="">All</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <button className="button secondary">Apply</button>
      </form>
      <div className="profile-summary">
        <div>
          <span>Billed</span>
          <strong>
            {money(dues.reduce((s, d) => s + (d.amount ?? 0), 0))}
          </strong>
        </div>
        <div>
          <span>Paid against dues</span>
          <strong>
            {money(dues.reduce((s, d) => s + (d.paid_amount ?? 0), 0))}
          </strong>
        </div>
        <div>
          <span>Pending</span>
          <strong>
            {money(dues.reduce((s, d) => s + (d.pending_amount ?? 0), 0))}
          </strong>
        </div>
      </div>
      <Panel
        title="Generate monthly dues"
        description="Repeat safely: existing dues stay unchanged. Prorated periods are generated after the period ends."
      >
        <ActionForm action={generateDuesAction} submit="Generate dues">
          <input
            type="month"
            name="month"
            aria-label="Month to generate"
            required
            defaultValue={selected}
            max={todayIST().slice(0, 7)}
          />
        </ActionForm>
      </Panel>
      <Panel title="Dues">
        {dues.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Resident</th>
                  <th>Room / bed</th>
                  <th>Period start</th>
                  <th>Due date</th>
                  <th>Billed</th>
                  <th>Pending</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dues.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link className="text-link" href={"/rent/" + d.id}>
                        {d.resident_name}
                      </Link>
                    </td>
                    <td>
                      {d.room_id
                        ? d.room_id + " / " + d.bed_label
                        : "Not recorded"}
                    </td>
                    <td>{dateLabel(d.period_start)}</td>
                    <td>{dateLabel(d.due_date)}</td>
                    <td>{money(d.amount ?? 0)}</td>
                    <td>{money(d.pending_amount ?? 0)}</td>
                    <td>
                      <Badge value={d.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            No dues match these filters. Generate eligible periods above.
          </p>
        )}
      </Panel>
    </>
  );
}
