import { requireStaff } from "@/lib/auth/session";
import { PageHeader, Panel, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { publishRulesAction } from "@/app/actions/finance";
import { todayIST, dateLabel } from "@/lib/format";
import { loadAll } from "@/lib/rows";
import { getNavLabel } from "@/lib/navigation-config";
export default async function Rules() {
  const { client, profile } = await requireStaff();
  const rules = await loadAll((a, b) =>
    client
      .from("rules_versions")
      .select("*")
      .order("effective_on", { ascending: false })
      .order("id")
      .range(a, b),
  );
  return (
    <>
      <PageHeader
        title={getNavLabel("/rules", profile.role)}
        description="Versioned documents. Acceptance is recorded from each tenancy’s details."
      />
      <Panel title="Publish a new version">
        <ActionForm
          action={publishRulesAction}
          submit="Publish immutable version"
        >
          <Field label="Version" name="version">
            <input
              id="version"
              name="version"
              maxLength={30}
              placeholder="2026-01"
              required
            />
          </Field>
          <Field label="Effective date" name="effective_on">
            <input
              id="effective_on"
              name="effective_on"
              type="date"
              defaultValue={todayIST()}
              required
            />
          </Field>
          <Field label="Rules document" name="content">
            <textarea
              id="content"
              name="content"
              rows={12}
              maxLength={30000}
              required
            />
          </Field>
        </ActionForm>
      </Panel>
      {rules.map((r) => (
        <Panel
          key={r.id}
          title={"Version " + r.version}
          description={"Effective " + dateLabel(r.effective_on)}
        >
          <div className="plain-text">{r.content}</div>
        </Panel>
      ))}
    </>
  );
}
