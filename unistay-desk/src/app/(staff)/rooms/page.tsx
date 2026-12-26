import Link from "next/link";
import { BedDouble } from "lucide-react";
import { PageHeader, Panel, Empty, Badge } from "@/components/ui";
import { roomData } from "@/lib/data";
import { money } from "@/lib/format";
import { requireStaff } from "@/lib/auth/session";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Rooms & beds" };
export default async function Rooms({
  searchParams,
}: {
  searchParams: Promise<{ floor?: string; status?: string; sharing?: string }>;
}) {
  const { profile } = await requireStaff();
  const params = await searchParams;
  const data = await roomData();
  const rows = data.rooms.map((room) => {
    const beds = data.beds.filter((b) => b.room_id === room.id);
    const vacant = beds.filter((b) => b.status === "vacant").length;
    return {
      ...room,
      beds,
      vacant,
      notice: beds.some((b) => b.status === "notice_period"),
      status: !beds.length ? "unconfigured" : vacant ? "available" : "full",
      rent: data.rates.find((r) => r.sharing_type === beds.length)
        ?.monthly_amount,
    };
  });
  const shown = rows.filter(
    (r) =>
      (!params.floor || String(r.floor) === params.floor) &&
      (!params.sharing || String(r.beds.length) === params.sharing) &&
      (!params.status ||
        (params.status === "notice" ? r.notice : r.status === params.status)),
  );
  return (
    <>
      <PageHeader
        title={getNavLabel("/rooms", profile.role)}
        description="48 rooms across six floors. Configure each room for the way it’s actually used."
      />
      <div className="room-summary">
        <span>
          <strong>{data.rooms.length}</strong> rooms
        </span>
        <span>
          <strong>{data.beds.length}</strong> configured beds
        </span>
        <span>
          <strong>{rows.filter((r) => r.beds.length === 0).length}</strong>{" "}
          rooms to configure
        </span>
      </div>
      <Panel>
        <form className="filters">
          <select
            name="floor"
            aria-label="Floor"
            defaultValue={params.floor ?? ""}
          >
            <option value="">All floors</option>
            {[1, 2, 3, 4, 5, 6].map((f) => (
              <option value={f} key={f}>
                Floor {f}
              </option>
            ))}
          </select>
          <select
            name="status"
            aria-label="Room status"
            defaultValue={params.status ?? ""}
          >
            <option value="">All statuses</option>
            <option value="available">Available beds</option>
            <option value="full">Full</option>
            <option value="notice">Has notice-period beds</option>
            <option value="unconfigured">Unconfigured</option>
          </select>
          <select
            name="sharing"
            aria-label="Sharing type"
            defaultValue={params.sharing ?? ""}
          >
            <option value="">All sharing types</option>
            {Array.from(
              new Set(
                rows.filter((r) => r.beds.length).map((r) => r.beds.length),
              ),
            )
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  {n}-sharing
                </option>
              ))}
          </select>
          <button className="button secondary">Apply filters</button>
          <Link href="/rooms" className="text-button">
            Reset
          </Link>
        </form>
        {shown.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Sharing</th>
                  <th>Monthly rent / bed</th>
                  <th>Vacant beds</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/rooms/${r.id}`} className="room-cell">
                        <span className="room-icon">
                          <BedDouble size={20} />
                        </span>
                        <span>
                          <strong>{r.id}</strong>
                          <small>Floor {r.floor}</small>
                        </span>
                      </Link>
                    </td>
                    <td>
                      {r.beds.length
                        ? `${r.beds.length}-sharing`
                        : "Not configured"}
                    </td>
                    <td>
                      {r.rent ? money(r.rent) : "—"}
                      {r.beds.length > 0 && !r.rent && (
                        <small className="warning-text">
                          Set rate in settings
                        </small>
                      )}
                    </td>
                    <td>
                      {r.beds.length ? (
                        <>
                          <strong>{r.vacant}</strong>
                          <span className="muted"> / {r.beds.length}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <Badge value={r.status} />
                      {r.notice && <small>Includes notice period</small>}
                    </td>
                    <td>
                      <Link className="text-link" href={`/rooms/${r.id}`}>
                        {r.beds.length ? "Manage" : "Configure"} →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No rooms match"
            description="Change or clear the filters to see more rooms."
          />
        )}
      </Panel>
    </>
  );
}
