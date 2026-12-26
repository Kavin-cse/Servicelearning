import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel, Badge } from "@/components/ui";
import { BedEditor } from "@/components/bed-editor";
import { requireStaff } from "@/lib/auth/session";
import { roomData, activeResidents } from "@/lib/data";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Configure room" };
export default async function Room({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const roomId = Number(id);
  if (!Number.isSafeInteger(roomId)) notFound();
  const { profile } = await requireStaff();
  const [inventory, residents] = await Promise.all([
    roomData(),
    activeResidents(),
  ]);
  const room = inventory.rooms.find((r) => r.id === roomId);
  if (!room) notFound();
  const beds = inventory.beds.filter((b) => b.room_id === roomId);
  const occupied = beds.some((b) => b.status !== "vacant");
  return (
    <>
      <Link href="/rooms" className="back-link">
        ← {getNavLabel("/rooms", profile.role)}
      </Link>
      <PageHeader
        title={`Room ${room.id}`}
        description={`Floor ${room.floor} · ${beds.length ? `${beds.length}-sharing` : "Awaiting bed configuration"}`}
      />
      <div className="content-grid">
        <Panel
          title="Bed configuration"
          description="Each bed has a label and its own cupboard number."
        >
          <BedEditor
            roomId={roomId}
            occupied={occupied}
            initial={beds.map((b) => ({
              label: b.label!,
              cupboard_number: b.cupboard_number!,
            }))}
          />
        </Panel>
        <Panel title="Current occupancy">
          {beds.length ? (
            <div className="form-stack">
              {beds.map((b) => {
                const r = residents.find((r) => r.bed_id === b.id);
                return (
                  <div className="bed-occupant" key={b.id}>
                    <div>
                      <strong>Bed {b.label}</strong>
                      <small>Cupboard {b.cupboard_number}</small>
                      {r ? (
                        <Link className="text-link" href={`/residents/${r.id}`}>
                          {r.name}
                        </Link>
                      ) : (
                        <span className="small muted">
                          No resident allocated
                        </span>
                      )}
                    </div>
                    <Badge value={b.status} />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted">
              Set a bed count to make this room available for allocation.
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}
