import Link from "next/link";
import {
  Users,
  BedDouble,
  CalendarDays,
  Plus,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";
import { PageHeader, Panel, Empty, Badge, TextLink } from "@/components/ui";
import { roomData } from "@/lib/data";
import { requireStaff } from "@/lib/auth/session";
import { dateLabel, todayIST } from "@/lib/format";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Overview" };
export default async function Desk() {
  const { client, profile } = await requireStaff();
  const [inventory, residents, notices, recent] = await Promise.all([
    roomData(),
    client.from("residents").select("id", { count: "exact", head: true }),
    client
      .from("vacate_requests")
      .select("*")
      .eq("status", "open")
      .order("intended_move_out_date"),
    client
      .from("resident_directory")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (residents.error || notices.error || recent.error)
    throw new Error("Unable to load overview.");
  const beds = inventory.beds;
  const vacant = beds.filter((b) => b.status === "vacant").length;
  const occupied = beds.length - vacant;
  const configured = new Set(beds.map((b) => b.room_id)).size;
  return (
    <>
      <PageHeader
        eyebrow={`${getNavLabel("/desk", profile.role).toUpperCase()} · ${dateLabel(todayIST()).toUpperCase()}`}
        title={`Hello, ${profile.display_name.split(" ")[0]}.`}
        description="Here’s where your property stands today."
        action={
          <Link className="button primary" href="/residents/new">
            <Plus size={17} />
            Add resident
          </Link>
        }
      />
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            Residents
            <Users size={19} />
          </div>
          <strong>{residents.count ?? 0}</strong>
          <span>All resident records</span>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            Occupied beds
            <BedDouble size={19} />
          </div>
          <strong>
            {occupied}
            <small> / {beds.length}</small>
          </strong>
          <span>
            {beds.length ? Math.round((occupied / beds.length) * 100) : 0}%
            occupancy
          </span>
        </div>
        <div className="stat-card accent">
          <div className="stat-label">
            Vacant beds
            <ArrowUpRight size={19} />
          </div>
          <strong>{vacant}</strong>
          <span>Ready for allocation</span>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            On notice
            <CalendarDays size={19} />
          </div>
          <strong>{notices.data.length}</strong>
          <span>Awaiting confirmed checkout</span>
        </div>
      </div>
      {configured < 48 && (
        <div className="setup-banner">
          <div>
            <span className="eyebrow">FINISH PROPERTY SETUP</span>
            <h2>{configured} of 48 rooms configured</h2>
            <p>
              Set the bed count and cupboard numbers for every room before
              launch.
            </p>
          </div>
          <Link href="/rooms?status=unconfigured" className="button secondary">
            Configure rooms
            <ArrowUpRight size={16} />
          </Link>
        </div>
      )}
      <div className="content-grid">
        <Panel
          title="Recent residents"
          description="The latest additions to your workspace."
          action={<TextLink href="/residents">View all</TextLink>}
        >
          {recent.data.length ? (
            <div className="resident-preview">
              {recent.data.map((r) => (
                <Link
                  href={`/residents/${r.id}`}
                  className="preview-row"
                  key={r.id}
                >
                  <span className="avatar light">{r.name?.slice(0, 1)}</span>
                  <span className="grow">
                    <strong>{r.name}</strong>
                    <small>
                      {r.room_id
                        ? `Room ${r.room_id} · Bed ${r.bed_label}`
                        : "Not allocated"}
                    </small>
                  </span>
                  <Badge value={r.status} />
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              title="Your first resident starts here"
              description="Add their contact details, then allocate a bed."
              action={
                <Link href="/residents/new" className="text-link">
                  Add a resident →
                </Link>
              }
            />
          )}
        </Panel>
        <Panel
          title="Upcoming move-outs"
          description="Notice dates don’t free a bed automatically."
          action={<TextLink href="/vacate">View tracker</TextLink>}
        >
          {notices.data.length ? (
            <div className="form-stack">
              {notices.data.slice(0, 5).map((n) => (
                <Link className="date-row" href="/vacate" key={n.id}>
                  <CalendarDays size={20} />
                  <span className="grow">
                    <strong>{dateLabel(n.intended_move_out_date)}</strong>
                    <small>Notice recorded {dateLabel(n.notice_date)}</small>
                  </span>
                  <Badge value="on_notice" />
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              title="No move-outs on notice"
              description="Record a resident’s notice when they plan to leave."
            />
          )}
        </Panel>
      </div>
      <div className="info-strip">
        <CheckCircle2 size={18} />
        <p>
          Every room has its own bed configuration. Shared facilities are never
          counted as rentable beds.
        </p>
      </div>
    </>
  );
}
