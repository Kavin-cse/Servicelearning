import { PageHeader, Panel, Badge, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { requireStaff } from "@/lib/auth/session";
import { getNavLabel } from "@/lib/navigation-config";
import {
  createWardenAction,
  toggleWardenAction,
} from "@/app/actions/operations";
export const metadata = { title: "Staff accounts" };
export default async function Staff() {
  const { client, profile } = await requireStaff();
  const { data, error } = await client
    .from("staff_profiles")
    .select("*")
    .order("created_at");
  if (error) throw new Error("Unable to load staff.");
  const enabledCount = data.filter((s) => s.enabled).length;
  return (
    <>
      <PageHeader
        title={getNavLabel("/staff", profile.role)}
        description="Create warden accounts and manage staff access. You cannot disable your own account or the last enabled account."
      />
      <div className="content-grid">
        <Panel title="Staff access">
          <div className="staff-list">
            {data.map((s) => (
              <div className="staff-row" key={s.user_id}>
                <div className="staff-person">
                  <span className="avatar light">
                    {s.display_name.slice(0, 1)}
                  </span>
                  <div>
                    <strong>{s.display_name}</strong>
                    <div className="inline-badges">
                      <Badge value={s.role} />
                      <span
                        className={`status-dot ${s.enabled ? "enabled" : "disabled"}`}
                      >
                        {s.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                  </div>
                </div>
                {s.user_id === profile.user_id ? (
                  <span className="muted small">Current account</span>
                ) : s.enabled && enabledCount <= 1 ? (
                  <span className="muted small">Last enabled</span>
                ) : (
                  <ActionForm
                    action={toggleWardenAction}
                    submit={s.enabled ? "Disable access" : "Enable access"}
                    danger={s.enabled}
                  >
                    <input type="hidden" name="id" value={s.user_id} />
                    <input
                      type="hidden"
                      name="enabled"
                      value={String(!s.enabled)}
                    />
                  </ActionForm>
                )}
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Create a warden"
          description="No invitation email is required. Share the initial credentials privately."
        >
          <ActionForm
            action={createWardenAction}
            submit="Create warden account"
          >
            <Field label="Display name" name="name">
              <input id="name" name="name" required maxLength={120} />
            </Field>
            <Field label="Email address" name="email">
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="off"
              />
            </Field>
            <Field
              label="Initial password"
              name="password"
              hint="At least 12 characters: uppercase, lowercase, number and symbol."
            >
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </Field>
            <p className="privacy-note">
              Ask the warden to change their password in My account. Residents
              never receive accounts.
            </p>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
