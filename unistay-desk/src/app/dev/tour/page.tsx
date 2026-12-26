import { notFound } from "next/navigation";
import { DevTourClient } from "./dev-tour-client";

export const metadata = {
  title: "3D Tour Dev Harness",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function DevTourPage() {
  if (
    process.env.NODE_ENV !== "development" &&
    process.env.UNISTAY_ENABLE_DEV_TOUR !== "1"
  ) {
    notFound();
  }
  return <DevTourClient />;
}
