import { money } from "@/lib/format";
import type {
  FloorNumber,
  PublicAvailability,
  TourSelection,
} from "@/lib/tour/types";

export interface AvailabilityTableProps {
  availability: PublicAvailability;
  selectedRoomNumber?: number | null;
  onSelectFloor?: (floor: FloorNumber) => void;
  onSelectRoom?: (roomNumber: number) => void;
  onEnquire?: (selection: TourSelection) => void;
  className?: string;
}

export function AvailabilityTable({
  availability,
  selectedRoomNumber,
  onSelectFloor,
  onSelectRoom,
  onEnquire,
  className = "",
}: AvailabilityTableProps) {
  if (availability.mode === "empty" || availability.mode === "unavailable") {
    return (
      <section id="availability"
        className={`pg-tour__availability ${className}`.trim()}
        aria-label="Room availability"
      >
        <p className="pg-tour__availability-empty" role="status">
          {availability.message ??
            "No beds available right now, register your interest."}
        </p>
      </section>
    );
  }

  return (
    <section id="availability"
      className={`pg-tour__availability ${className}`.trim()}
      aria-label="Room and bed availability by floor"
    >
      <div className="pg-tour__availability-summary">
        <p>
          <strong>{availability.totalFreeBeds}</strong> free bed
          {availability.totalFreeBeds === 1 ? "" : "s"} across{" "}
          <strong>{availability.totalConfiguredBeds}</strong> configured beds
          {availability.mode === "aggregate" && (
            <span> · Summary by floor and sharing type</span>
          )}
        </p>
        {!availability.hasFreeBeds && (
          <p className="pg-tour__availability-full" role="status">
            All currently configured beds are occupied. Register your interest for
            upcoming openings.
          </p>
        )}
      </div>

      {availability.mode === "room" ? (
        <div className="pg-tour__table-wrap">
          <table className="pg-tour__table">
            <thead>
              <tr>
                <th scope="col">Floor</th>
                <th scope="col">Room</th>
                <th scope="col">Sharing</th>
                <th scope="col">Free beds</th>
                <th scope="col">Rent / bed</th>
                {(onSelectRoom || onEnquire) && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {availability.rooms.map((room) => {
                const isSelected = selectedRoomNumber === room.roomNumber;
                const selection: TourSelection = {
                  floor: room.floor,
                  roomNumber: room.roomNumber,
                  sharing: room.sharing,
                  rentPerBed: room.rentPerBed,
                  freeBeds: room.freeBeds,
                  bedCount: room.bedCount,
                  ...(room.freeBeds > 0
                    ? {
                        freeBedLabels: Array.from(
                          { length: room.freeBeds },
                          (_, i) => `Bed ${i + 1}`,
                        ),
                      }
                    : {}),
                };
                return (
                  <tr
                    key={room.roomNumber}
                    data-selected={isSelected ? "true" : undefined}
                  >
                    <td>Floor {room.floor}</td>
                    <td>Room {room.roomNumber}</td>
                    <td>{room.sharing}-sharing</td>
                    <td>
                      {room.freeBeds} / {room.bedCount} free
                    </td>
                    <td>
                      {room.rentPerBed !== null
                        ? `${money(room.rentPerBed)}/mo`
                        : "Contact"}
                    </td>
                    {(onSelectRoom || onEnquire) && (
                      <td className="pg-tour__table-actions">
                        {onSelectRoom && (
                          <button
                            type="button"
                            className="pg-tour__table-btn"
                            onClick={() => onSelectRoom(room.roomNumber)}
                          >
                            View
                          </button>
                        )}
                        {onEnquire && (
                          <button
                            type="button"
                            className="pg-tour__table-btn"
                            onClick={() => onEnquire(selection)}
                          >
                            Enquire
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="pg-tour__table-wrap">
          <table className="pg-tour__table">
            <thead>
              <tr>
                <th scope="col">Floor</th>
                <th scope="col">Sharing</th>
                <th scope="col">Free beds</th>
                <th scope="col">Rent / bed</th>
                {(onSelectFloor || onEnquire) && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {availability.floors.flatMap((floorSummary) =>
                floorSummary.sharingSummaries.map((share) => {
                  const selection: TourSelection = {
                    floor: floorSummary.floor,
                    roomNumber: null,
                    sharing: share.sharing,
                    rentPerBed: share.rentPerBed,
                    freeBeds: share.freeBeds,
                    bedCount: share.bedCount,
                  };
                  return (
                    <tr key={`${floorSummary.floor}-${share.sharing}`}>
                      <td>Floor {floorSummary.floor}</td>
                      <td>{share.sharing}-sharing</td>
                      <td>
                        {share.freeBeds} / {share.bedCount} free
                      </td>
                      <td>
                        {share.rentPerBed !== null
                          ? `${money(share.rentPerBed)}/mo`
                          : "Contact"}
                      </td>
                      {(onSelectFloor || onEnquire) && (
                        <td className="pg-tour__table-actions">
                          {onSelectFloor && (
                            <button
                              type="button"
                              className="pg-tour__table-btn"
                              onClick={() => onSelectFloor(floorSummary.floor)}
                            >
                              View floor
                            </button>
                          )}
                          {onEnquire && (
                            <button
                              type="button"
                              className="pg-tour__table-btn"
                              onClick={() => onEnquire(selection)}
                            >
                              Enquire
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
