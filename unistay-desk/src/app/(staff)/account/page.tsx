import { PageHeader, Panel, Field, Badge } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { MfaEnrollment } from "@/components/mfa";
import { requireStaff } from "@/lib/auth/session";
import { changePasswordAction, removeMfaAction } from "@/app/actions/auth";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "My account" };
export default async function Account() {
  const { client, profile, user } = await requireStaff();
  const factors = await client.auth.mfa.listFactors();
  if (factors.error) throw new Error("Unable to load account security.");
  return (
    <>
      <PageHeader
        title={getNavLabel("/account", profile.role)}
        description="Your profile and sign-in security."
      />
      <div className="content-grid">
        <div className="form-stack">
          <Panel title="Staff profile">
            <dl className="detail-list">
              <div>
                <dt>Name</dt>
                <dd>{profile.display_name}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>
                  <Badge value={profile.role} />
                </dd>
              </div>
            </dl>
          </Panel>
          <Panel
            title="Two-step sign-in"
            description="Authenticator-app TOTP. No paid SMS service."
          >
            {factors.data.totp.length ? (
              <div className="form-stack">
                <p className="message success">
                  Authenticator enabled. Both the UI and database require
                  verification for your account.
                </p>
                {factors.data.totp.map((f) => (
                  <ActionForm
                    action={removeMfaAction}
                    key={f.id}
                    submit="Remove authenticator"
                    danger
                  >
                    <input type="hidden" name="factorId" value={f.id} />
                    <p>{f.friendly_name ?? "Authenticator app"}</p>
                  </ActionForm>
                ))}
                <p className="hint">
                  To require TOTP for every staff account, enable enforcement in
                  Settings. Keep owner-controlled account recovery available.
                </p>
              </div>
            ) : (
              <MfaEnrollment />
            )}
          </Panel>
        </div>
        <Panel title="Change password">
          <ActionForm action={changePasswordAction} submit="Update password">
            <Field label="Current password" name="current">
              <input
                id="current"
                name="current"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </Field>
            <Field
              label="New password"
              name="new-password"
              hint="12+ characters, with uppercase, lowercase, a number and a symbol."
            >
              <input
                id="new-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
              />
            </Field>
            <Field label="Confirm new password" name="confirm">
              <input
                id="confirm"
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
              />
            </Field>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
