import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
import { month, monthBounds } from "@/lib/finance";
import { todayIST, money } from "@/lib/format";
import { Panel, Field } from "@/components/ui";
export async function DashboardFinance({ selected }: { selected?: string }) {
  const { client } = await requireStaff();
  const m = month.safeParse(selected).success
    ? selected!
    : todayIST().slice(0, 7);
  const { start, end } = monthBounds(m);
  const [dues, notices] = await Promise.all([
    client
      .from("due_balances")
      .select("paid_amount,pending_amount,status")
      .gte("period_start", start)
      .lt("period_start", end),
    client
      .from("notices")
      .select("*")
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (dues.error || notices.error)
    throw new Error("Unable to load dashboard summary.");
  return (
    <>
      <Panel title="Rent at a glance">
        <form className="filters">
          <Field label="Billing month" name="month">
            <input id="month" name="month" type="month" defaultValue={m} />
          </Field>
          <button className="button secondary">Apply</button>
        </form>
        <div className="profile-summary">
          <div>
            <span>Paid against these dues</span>
            <strong>
              {money(dues.data.reduce((s, d) => s + (d.paid_amount ?? 0), 0))}
            </strong>
          </div>
          <div>
            <span>Pending</span>
            <strong>
              {money(
                dues.data.reduce((s, d) => s + (d.pending_amount ?? 0), 0),
              )}
            </strong>
          </div>
          <div>
            <span>Overdue</span>
            <strong>
              {money(
                dues.data
                  .filter((d) => d.status === "overdue")
                  .reduce((s, d) => s + (d.pending_amount ?? 0), 0),
              )}
            </strong>
          </div>
        </div>
      </Panel>
      <Panel
        title="Notice board"
        action={
          <Link className="text-link" href="/notices">
            All notices →
          </Link>
        }
      >
        {notices.data.map((n) => (
          <article key={n.id}>
            <h3>
              {n.pinned ? "Pinned · " : ""}
              {n.title}
            </h3>
            <p className="plain-text">{n.body}</p>
            <small>
              {new Date(n.created_at).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              · {n.is_public ? "Public" : "Staff only"}
            </small>
          </article>
        ))}
        {!notices.data.length && <p className="muted">No notices yet.</p>}
      </Panel>
    </>
  );
}
