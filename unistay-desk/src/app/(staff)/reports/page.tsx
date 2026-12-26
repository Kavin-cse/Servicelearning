import { requireStaff } from "@/lib/auth/session";
import { getNavLabel } from "@/lib/navigation-config";
import { PageHeader, Panel, Field } from "@/components/ui";
import { month } from "@/lib/finance";
import { reportSchema } from "@/lib/reports";
import { todayIST, money } from "@/lib/format";
import { CollectionChart } from "@/components/collection-chart";
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { client, profile } = await requireStaff();
  const q = await searchParams;
  const m = month.safeParse(q.month).success
    ? q.month!
    : todayIST().slice(0, 7);
  const { data, error } = await client.rpc("monthly_report", {
    p_month: m + "-01",
  });
  if (error) throw new Error("Unable to load owner report.");
  const r = reportSchema.parse(data);
  return (
    <>
      <PageHeader
        title={getNavLabel("/reports", profile.role)}
        description="Monthly financial summary, occupancy snapshot and complete Excel export."
        action={
          <a className="button primary" href={"/api/reports/export?month=" + m}>
            Export Excel
          </a>
        }
      />
      <form className="filters">
        <Field label="Report month" name="month">
          <input id="month" name="month" type="month" defaultValue={m} />
        </Field>
        <button className="button secondary">Apply</button>
      </form>
      <div className="stats-grid">
        {[
          ["Collected", money(r.collected)],
          ["Pending", money(r.pending)],
          ["Current occupancy", r.occupancy + "%"],
          ["Current vacant beds", String(r.vacant)],
        ].map(([label, value]) => (
          <div className="stat-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <Panel title="Collection trend">
        <CollectionChart data={r.trend} />
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Collected</th>
            </tr>
          </thead>
          <tbody>
            {r.trend.map((x) => (
              <tr key={x.month}>
                <td>{x.month}</td>
                <td>{money(x.collected)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Panel title="How this report is counted">
        <p>
          Collected uses payment dates in {m} and excludes voided payments.
          Pending is the current unpaid balance of dues whose billing period
          starts in {m}. These are different measures, so their sum need not
          equal rent billed.
        </p>
        <p>
          Occupancy is the current snapshot, not a reconstructed historical
          capacity. {r.occupied} of {r.beds} configured beds are occupied,
          including notice-period beds.
        </p>
        <p>
          Excel includes every matching due and payment, including void reasons;
          it excludes ID numbers and guardian contacts. Snapshot:{" "}
          {new Date(r.as_of).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}{" "}
          IST.
        </p>
      </Panel>
    </>
  );
}
