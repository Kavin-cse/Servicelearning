import Link from "next/link";
import { PageHeader, Panel, Empty, Badge } from "@/components/ui";
import { requireStaff } from "@/lib/auth/session";
import { activeResidents } from "@/lib/data";
import { dateLabel, todayIST } from "@/lib/format";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Vacate tracker" };
export default async function Vacate() {
  const { client, profile } = await requireStaff();
  const [notices, residents] = await Promise.all([
    client
      .from("vacate_requests")
      .select("*")
      .eq("status", "open")
      .order("intended_move_out_date"),
    activeResidents(),
  ]);
  if (notices.error) throw new Error("Unable to load notices.");
  return (
    <>
      <PageHeader
        title={getNavLabel("/vacate", profile.role)}
        description="Track notice periods and confirm when a resident actually moves out."
      />
      <div className="message info">
        A notice-period bed remains occupied. Open the resident’s profile to
        cancel notice or complete checkout.
      </div>
      <Panel
        title={`${notices.data.length} open notice${notices.data.length === 1 ? "" : "s"}`}
      >
        {notices.data.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Resident</th>
                  <th>Room / bed</th>
                  <th>Notice recorded</th>
                  <th>Intended move-out</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {notices.data.map((n) => {
                  const r = residents.find(
                    (r) => r.tenancy_id === n.tenancy_id,
                  );
                  return (
                    <tr key={n.id}>
                      <td>{r?.name ?? "Resident"}</td>
                      <td>
                        {r?.room_id} / {r?.bed_label}
                      </td>
                      <td>{dateLabel(n.notice_date)}</td>
                      <td>
                        {dateLabel(n.intended_move_out_date)}
                        {n.intended_move_out_date < todayIST() && (
                          <small className="warning-text">
                            Past intended date — confirm with resident
                          </small>
                        )}
                      </td>
                      <td>
                        <Badge value="notice_period" />
                      </td>
                      <td>
                        {r && (
                          <Link
                            href={`/residents/${r.id}`}
                            className="text-link"
                          >
                            Manage →
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No residents on notice"
            description="Record a notice from the resident’s profile when they intend to move out."
          />
        )}
      </Panel>
    </>
  );
}
