import { requireStaff } from "@/lib/auth/session";
import { getNavLabel } from "@/lib/navigation-config";
import { PageHeader, Panel, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { saveSettingsAction, saveRateAction } from "@/app/actions/operations";
import { money } from "@/lib/format";
export const metadata = { title: "Settings" };
export default async function Settings() {
  const { client, profile } = await requireStaff();
  const [settings, rates] = await Promise.all([
    client.from("settings").select("*").single(),
    client.from("rent_rates").select("*").order("sharing_type"),
  ]);
  if (settings.error || rates.error)
    throw new Error("Unable to load settings.");
  const s = settings.data;
  return (
    <>
      <PageHeader
        title={getNavLabel("/settings", profile.role)}
        description="Staff controls for rent defaults, billing, public availability and account security."
      />
      <div className="content-grid">
        <Panel title="Preferences">
          <ActionForm action={saveSettingsAction}>
            <Field label="PG name" name="pg_name">
              <input
                id="pg_name"
                name="pg_name"
                defaultValue={s.pg_name}
                required
                maxLength={120}
              />
            </Field>
            <div className="form-grid">
              <Field label="Billing cycle" name="billing_cycle">
                <select
                  id="billing_cycle"
                  name="billing_cycle"
                  defaultValue={s.billing_cycle}
                >
                  <option value="calendar_month">Calendar month</option>
                  <option value="move_in_anniversary">
                    Move-in anniversary
                  </option>
                </select>
              </Field>
              <Field
                label="Payment due day"
                name="due_day"
                hint="First occurrence on or after the period starts."
              >
                <input
                  id="due_day"
                  name="due_day"
                  type="number"
                  min={1}
                  max={28}
                  defaultValue={s.due_day}
                  required
                />
              </Field>
            </div>
            <Field
              label="Rent on sharing-type transfer"
              name="transfer_rent_behavior"
            >
              <select
                id="transfer_rent_behavior"
                name="transfer_rent_behavior"
                defaultValue={s.transfer_rent_behavior}
              >
                <option value="next_due_month">
                  New rate from next billing period
                </option>
                <option value="transfer_date">
                  New rate from transfer date
                </option>
              </select>
            </Field>
            <label className="checkbox">
              <input
                type="checkbox"
                name="prorate_mid_month"
                defaultChecked={s.prorate_mid_month}
              />
              <span>Prorate mid-period move-in and move-out</span>
            </label>
            <p className="hint">
              Transfer rate scheduling and dues generation use these settings;
              issued dues are protected.
            </p>
            <div className="form-divider" />
            <label className="checkbox">
              <input
                type="checkbox"
                name="enforce_admin_mfa"
                defaultChecked={s.enforce_admin_mfa}
              />
              <span>
                Require TOTP for every staff account
                <small>
                  Enroll and verify your authenticator before enabling.
                </small>
              </span>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                name="store_full_id_numbers"
                defaultChecked={s.store_full_id_numbers}
              />
              <span>
                Allow optional encrypted full-ID storage
                <small>
                  Off by default. Requires a server encryption key. Remove
                  existing full IDs before switching this off.
                </small>
              </span>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                name="show_room_availability"
                defaultChecked={s.show_room_availability}
              />
              <span>
                Show room-level availability publicly
                <small>
                  When off, the public page and 3D tour show only per-floor and
                  sharing-type totals.
                </small>
              </span>
            </label>
            <p className="privacy-note">
              All dates and billing boundaries use Asia/Kolkata.
            </p>
          </ActionForm>
        </Panel>
        <div className="form-stack">
          <Panel
            title="Monthly rent per bed"
            description="All-inclusive: meals, snacks, internet, power and shared facilities."
          >
            <div className="rate-list">
              {rates.data.map((r) => (
                <div key={r.sharing_type}>
                  <span>{r.sharing_type}-sharing</span>
                  <strong>{money(r.monthly_amount)}</strong>
                </div>
              ))}
            </div>
            <div className="form-divider" />
            <ActionForm action={saveRateAction} submit="Save sharing rate">
              <Field label="Sharing type (bed count)" name="sharing_type">
                <input
                  name="sharing_type"
                  id="sharing_type"
                  type="number"
                  min={1}
                  max={12}
                  required
                  placeholder="e.g. 2"
                />
              </Field>
              <Field label="Monthly amount (₹)" name="monthly_amount">
                <input
                  name="monthly_amount"
                  id="monthly_amount"
                  type="number"
                  min="0.01"
                  max="999999.99"
                  step="0.01"
                  required
                />
              </Field>
              <p className="hint">
                Updates the default room rate. Existing issued dues and tenancy
                rate snapshots are not rewritten.
              </p>
            </ActionForm>
          </Panel>
          <Panel title="Private by default">
            <p className="muted">
              Public signup is disabled in Supabase, not through this screen.
              Keep both storage buckets private. The public vacancy interface
              returns aggregate counts only.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
