import Link from "next/link";
import { PageHeader, Panel } from "@/components/ui";
import { ResidentForm } from "@/components/resident-form";
import { requireStaff } from "@/lib/auth/session";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Add resident" };
export default async function NewResident() {
  const { profile } = await requireStaff();
  return (
    <>
      <Link href="/residents" className="back-link">
        ← {getNavLabel("/residents", profile.role)}
      </Link>
      <PageHeader
        title="A new stay starts here."
        description="Add the resident’s essential details. Allocate their bed in the next step."
      />
      <Panel title="Resident details" className="form-panel">
        <ResidentForm />
      </Panel>
    </>
  );
}
