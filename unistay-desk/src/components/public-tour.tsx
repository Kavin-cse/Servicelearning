"use client";

import { AvailabilityTable, PgTour, type PublicAvailability } from "./tour";

export function PublicTour({
  availability,
  whatsapp,
}: {
  availability: PublicAvailability;
  whatsapp: string | null;
}) {
  if (!availability.totalConfiguredBeds) {
    return <AvailabilityTable availability={availability} />;
  }
  return (
    <PgTour
      availability={availability}
      onEnquire={(selection) => {
        if (!whatsapp) {
          document.getElementById("location")?.focus();
          return;
        }
        const place =
          selection.bedCount && selection.roomNumber
            ? `room ${selection.roomNumber}`
            : `floor ${selection.floor}`;
        const sharing = selection.sharing
          ? ` (${selection.sharing}-sharing)`
          : "";
        const link = new URL(whatsapp);
        link.searchParams.set(
          "text",
          `Hi, could you confirm availability and move-in details for ${place}${sharing} at Unistay Boys PG?`,
        );
        window.open(link, "_blank", "noopener,noreferrer");
      }}
    />
  );
}
