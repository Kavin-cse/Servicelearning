import Link from "next/link";
import { PageHeader, Panel, Empty, Badge } from "@/components/ui";
import { activeResidents } from "@/lib/data";
import { dateLabel, money } from "@/lib/format";
import { requireStaff } from "@/lib/auth/session";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Tenancies" };
export default async function Tenancies() {
  const { profile } = await requireStaff();
  const residents = await activeResidents();
  return (
    <>
      <PageHeader
        title={getNavLabel("/tenancies", profile.role)}
        description="Every current stay, with room transfers managed from the resident’s profile."
      />
      <Panel>
        {residents.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Resident</th>
                  <th>Allocation</th>
                  <th>Move-in date</th>
                  <th>Rent override</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {residents.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/residents/${r.id}`} className="strong-link">
                        {r.name}
                      </Link>
                    </td>
                    <td>
                      Room {r.room_id}
                      <small>
                        Bed {r.bed_label} · Cupboard {r.cupboard_number}
                      </small>
                    </td>
                    <td>{dateLabel(r.move_in_date)}</td>
                    <td>
                      {r.rent_override ? money(r.rent_override) : "Room rate"}
                    </td>
                    <td>
                      <Badge value={r.status} />
                    </td>
                    <td>
                      <Link className="text-link" href={`/residents/${r.id}`}>
                        Manage stay →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No active tenancies"
            description="Add a resident and allocate a vacant bed to start their stay."
            action={
              <Link href="/residents" className="button primary">
                Go to residents
              </Link>
            }
          />
        )}
      </Panel>
    </>
  );
}
