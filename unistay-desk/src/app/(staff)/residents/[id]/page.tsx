import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { uuid } from "@/lib/validation/forms";
import { PageHeader, Panel, Badge, Field } from "@/components/ui";
import { ResidentForm } from "@/components/resident-form";
import { ActionForm } from "@/components/forms";
import { IdentityPanel } from "@/components/identity-panel";
import {
  startTenancyAction,
  recordNoticeAction,
  transferBedAction,
  checkoutAction,
  cancelNoticeAction,
} from "@/app/actions/operations";
import { dateLabel, todayIST, money } from "@/lib/format";
import { roomData } from "@/lib/data";
import { getNavLabel } from "@/lib/navigation-config";
export const metadata = { title: "Resident details" };
export default async function ResidentDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { client, profile } = await requireStaff();
  const [resident, directory, history, inventory, settings] = await Promise.all(
    [
      client.from("residents").select("*").eq("id", id).maybeSingle(),
      client.from("resident_directory").select("*").eq("id", id).maybeSingle(),
      client
        .from("tenancies")
        .select("*")
        .eq("resident_id", id)
        .order("move_in_date", { ascending: false })
        .limit(50),
      roomData(),
      client.from("settings").select("*").single(),
    ],
  );
  if (resident.error || directory.error || history.error || settings.error)
    throw new Error("Unable to load resident.");
  if (!resident.data) notFound();
  const r = resident.data;
  const current = directory.data;
  const tid = current?.tenancy_id;
  const today = todayIST();
  const notice = tid
    ? await client
        .from("vacate_requests")
        .select("*")
        .eq("tenancy_id", tid)
        .eq("status", "open")
        .maybeSingle()
    : null;
  if (notice?.error) throw new Error("Unable to load notice.");
  const rates = tid
    ? await client
        .from("tenancy_rates")
        .select("*")
        .eq("tenancy_id", tid)
        .order("effective_from", { ascending: false })
        .limit(20)
    : null;
  if (rates?.error) throw new Error("Unable to load rates.");
  const secret = await client
    .from("resident_identity_secrets")
    .select("resident_id")
    .eq("resident_id", id)
    .maybeSingle();
  if (secret?.error) throw new Error("Unable to load identity status.");
  const tenancyIds = history.data.map((t) => t.id);
  const allocations = tenancyIds.length
    ? await client
        .from("bed_allocations")
        .select("*")
        .in("tenancy_id", tenancyIds)
        .order("starts_on", { ascending: false })
        .order("id")
        .limit(100)
    : null;
  if (allocations?.error) throw new Error("Unable to load allocation history.");
  const bedIds = [...new Set((allocations?.data ?? []).map((a) => a.bed_id))];
  const historicBeds = bedIds.length
    ? await client.from("beds").select("id,room_id,label").in("id", bedIds)
    : null;
  if (historicBeds?.error)
    throw new Error("Unable to load historic bed labels.");
  const bedNames = new Map(
    (historicBeds?.data ?? []).map((b) => [
      b.id,
      `Room ${b.room_id} · Bed ${b.label}`,
    ]),
  );
  const vacant = inventory.beds.filter((b) => b.status === "vacant");
  const options = vacant.map((b) => (
    <option key={b.id} value={b.id ?? ""}>
      Room {b.room_id} · Bed {b.label} · Cupboard {b.cupboard_number}
    </option>
  ));
  return (
    <>
      <Link href="/residents" className="back-link">
        ← {getNavLabel("/residents", profile.role)}
      </Link>
      <PageHeader
        title={r.name}
        description={r.college_or_workplace ?? "Resident profile"}
        action={<Badge value={current?.status ?? "active"} />}
      />
      {(await searchParams).saved && (
        <p className="message success">Resident details saved.</p>
      )}
      <div className="profile-summary">
        <div>
          <span>Phone</span>
          <strong>{r.phone}</strong>
        </div>
        <div>
          <span>Guardian</span>
          <strong>{r.guardian_name}</strong>
          <small>{r.guardian_phone}</small>
        </div>
        <div>
          <span>Allocation</span>
          <strong>
            {current?.room_id
              ? `Room ${current.room_id} · ${current.bed_label}`
              : "Not allocated"}
          </strong>
          {current?.cupboard_number && (
            <small>Cupboard {current.cupboard_number}</small>
          )}
        </div>
        <div>
          <span>ID proof</span>
          <strong>•••• {r.id_last_four}</strong>
          <small>{r.id_type.replaceAll("_", " ")}</small>
        </div>
      </div>
      <div className="content-grid">
        <div className="form-stack">
          <Panel title="Resident details">
            <ResidentForm resident={r} />
          </Panel>
          <Panel title="Optional sensitive ID">
            <IdentityPanel
              residentId={id}
              stored={!!secret?.data}
              enabled={settings.data.store_full_id_numbers}
            />
          </Panel>
        </div>
        <div className="form-stack">
          {!tid ? (
            <Panel
              title="Allocate a bed"
              description="Only vacant, configured beds can be selected."
            >
              {vacant.length ? (
                <ActionForm action={startTenancyAction} submit="Start tenancy">
                  <input type="hidden" name="resident_id" value={id} />
                  <Field label="Vacant bed" name="bed_id">
                    <select id="bed_id" name="bed_id" required defaultValue="">
                      <option value="" disabled>
                        Select a bed
                      </option>
                      {options}
                    </select>
                  </Field>
                  <Field label="Move-in date" name="move_in_date">
                    <input
                      id="move_in_date"
                      type="date"
                      name="move_in_date"
                      required
                      max={today}
                      defaultValue={today}
                    />
                  </Field>
                  <Field
                    label="Monthly rent override (optional)"
                    name="rent_override"
                    hint="Leave blank to use the sharing rate."
                  >
                    <input
                      id="rent_override"
                      name="rent_override"
                      type="number"
                      min="0.01"
                      max="999999.99"
                      step="0.01"
                      placeholder="Use room rate"
                    />
                  </Field>
                </ActionForm>
              ) : (
                <p className="muted">
                  No vacant beds are configured.{" "}
                  <Link className="text-link" href="/rooms">
                    Configure rooms →
                  </Link>
                </p>
              )}
            </Panel>
          ) : (
            <>
              <Panel title="Current tenancy">
                <dl className="detail-list">
                  <div>
                    <dt>Moved in</dt>
                    <dd>{dateLabel(current?.move_in_date ?? null)}</dd>
                  </div>
                  <div>
                    <dt>Rent override</dt>
                    <dd>
                      {current?.rent_override
                        ? money(current.rent_override)
                        : "Room rate"}
                    </dd>
                  </div>
                  <div>
                    <dt>Transfer rate policy</dt>
                    <dd>
                      {settings.data.transfer_rent_behavior === "next_due_month"
                        ? "Next billing period"
                        : "Transfer date"}
                    </dd>
                  </div>
                </dl>
                {rates?.data?.map((rate) => (
                  <div className="rate-row" key={rate.id}>
                    <span>
                      {rate.effective_from > today ? "Scheduled" : "Rate from"}{" "}
                      {dateLabel(rate.effective_from)}
                    </span>
                    <strong>{money(rate.monthly_amount)}</strong>
                  </div>
                ))}
              </Panel>
              <Panel
                title="Transfer to another bed"
                description="The existing tenancy and its payment history stay together."
              >
                {vacant.length ? (
                  <ActionForm action={transferBedAction} submit="Transfer bed">
                    <input type="hidden" name="tenancy_id" value={tid} />
                    <Field label="Destination bed" name="transfer_bed">
                      <select
                        id="transfer_bed"
                        name="bed_id"
                        required
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Select a vacant bed
                        </option>
                        {options}
                      </select>
                    </Field>
                    <Field label="Transfer date" name="transfer_date">
                      <input
                        id="transfer_date"
                        name="date"
                        type="date"
                        required
                        defaultValue={today}
                        max={today}
                        min={current?.move_in_date ?? undefined}
                      />
                    </Field>
                  </ActionForm>
                ) : (
                  <p className="muted">No other vacant beds are available.</p>
                )}
              </Panel>
              <Panel
                title={
                  notice?.data ? "Notice recorded" : "Record vacate notice"
                }
              >
                {notice?.data ? (
                  <>
                    <p className="notice-date">
                      Intended move-out:{" "}
                      <strong>
                        {dateLabel(notice.data.intended_move_out_date)}
                      </strong>
                    </p>
                    <ActionForm
                      action={cancelNoticeAction}
                      submit="Cancel notice"
                    >
                      <input type="hidden" name="tenancy_id" value={tid} />
                    </ActionForm>
                  </>
                ) : (
                  <ActionForm
                    action={recordNoticeAction}
                    submit="Record notice"
                  >
                    <input type="hidden" name="tenancy_id" value={tid} />
                    <Field label="Intended move-out date" name="intended_date">
                      <input
                        id="intended_date"
                        name="intended_date"
                        type="date"
                        min={today}
                        required
                      />
                    </Field>
                    <p className="hint">
                      The bed stays occupied until staff confirm checkout.
                    </p>
                  </ActionForm>
                )}
              </Panel>
              <Panel
                title="Complete move-out"
                description="Confirms physical checkout and releases the bed."
              >
                <ActionForm
                  action={checkoutAction}
                  submit="Confirm checkout"
                  danger
                >
                  <input type="hidden" name="tenancy_id" value={tid} />
                  <Field label="Actual move-out date" name="checkout_date">
                    <input
                      id="checkout_date"
                      name="date"
                      type="date"
                      max={today}
                      min={current?.move_in_date ?? undefined}
                      defaultValue={today}
                      required
                    />
                  </Field>
                  <label className="checkbox">
                    <input name="confirmed" type="checkbox" required />
                    <span>
                      The resident has physically moved out. Deposit settlement
                      is handled separately.
                    </span>
                  </label>
                </ActionForm>
              </Panel>
            </>
          )}
        </div>
      </div>
      <Panel
        title="Bed allocation and transfer history"
        description="Latest 100 allocations across the most recent 50 stays. End dates are exclusive; same-day moves remain recorded. Labels reflect current bed names."
      >
        {allocations?.data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Bed</th>
                  <th>From</th>
                  <th>Until</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {allocations.data.map((a) => (
                  <tr key={a.id}>
                    <td>{bedNames.get(a.bed_id) ?? "Previous bed"}</td>
                    <td>{dateLabel(a.starts_on)}</td>
                    <td>{dateLabel(a.ends_on)}</td>
                    <td>
                      {a.ends_on === null
                        ? "Current"
                        : a.ends_on === a.starts_on
                          ? "Same-day move"
                          : "Ended"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No bed allocations yet.</p>
        )}
      </Panel>
      <Panel title="Tenancy history" description="Most recent 50 stays.">
        {history.data.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Move-in</th>
                  <th>Move-out</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.data.map((t) => (
                  <tr key={t.id}>
                    <td>{dateLabel(t.move_in_date)}</td>
                    <td>{dateLabel(t.move_out_date)}</td>
                    <td>
                      <Badge value={t.move_out_date ? "moved_out" : "active"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No tenancy has been started yet.</p>
        )}
      </Panel>
    </>
  );
}
