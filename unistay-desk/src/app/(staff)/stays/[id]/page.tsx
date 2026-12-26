import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { uuid } from "@/lib/validation/forms";
import { checklistLabels } from "@/lib/finance";
import { PageHeader, Panel, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { PhotoUpload } from "@/components/photo-upload";
import {
  depositAction,
  deductionAction,
  removeDeductionAction,
  settleDepositAction,
  checklistAction,
  acceptRulesAction,
  overrideAction,
} from "@/app/actions/finance";
import { todayIST, money, dateLabel } from "@/lib/format";
export default async function Stay({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client } = await requireStaff();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { data: t, error } = await client
    .from("tenancies")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Unable to load stay.");
  if (!t) notFound();
  const [resident, checklists, rules, acceptances, deposit] = await Promise.all(
    [
      client.from("residents").select("name").eq("id", t.resident_id).single(),
      client.from("checklists").select("*").eq("tenancy_id", id),
      client
        .from("rules_versions")
        .select("*")
        .order("effective_on", { ascending: false })
        .limit(100),
      client.from("rules_acceptances").select("*").eq("tenancy_id", id),
      client
        .from("deposit_balances")
        .select("*")
        .eq("tenancy_id", id)
        .maybeSingle(),
    ],
  );
  if (
    resident.error ||
    checklists.error ||
    rules.error ||
    acceptances.error ||
    deposit?.error
  )
    throw new Error("Unable to load tenancy details.");
  const cids = checklists.data.map((c) => c.id);
  const [items, photos, deductions] = await Promise.all([
    cids.length
      ? client.from("checklist_items").select("*").in("checklist_id", cids)
      : Promise.resolve(null),
    cids.length
      ? client
          .from("checklist_photos")
          .select("id,checklist_id,created_at")
          .in("checklist_id", cids)
          .order("created_at")
      : Promise.resolve(null),
    deposit?.data
      ? client
          .from("deposit_deductions")
          .select("*")
          .eq("deposit_id", deposit.data.id!)
      : Promise.resolve(null),
  ]);
  if (items?.error || photos?.error || deductions?.error)
    throw new Error("Unable to load condition details.");
  const d = deposit?.data;
  const today = todayIST();
  return (
    <>
      <Link className="back-link" href={"/residents/" + t.resident_id}>
        ← Resident profile
      </Link>
      <PageHeader
        title={resident.data.name + " · stay"}
        description={`${dateLabel(t.move_in_date)} → ${t.move_out_date ? dateLabel(t.move_out_date) : "Current"}`}
      />
      <div className="content-grid">
        <Panel title="Security deposit">
          {!d ? (
            <ActionForm action={depositAction} submit="Record deposit">
              <input type="hidden" name="tenancy_id" value={id} />
              <Field label="Amount received (INR)" name="deposit_amount">
                <input
                  id="deposit_amount"
                  type="number"
                  name="amount"
                  min="0"
                  step="0.01"
                  required
                />
              </Field>
              <Field label="Received on" name="received_on">
                <input
                  id="received_on"
                  type="date"
                  name="received_on"
                  max={today}
                  defaultValue={today}
                  required
                />
              </Field>
            </ActionForm>
          ) : (
            <>
              <p>
                Received: <strong>{money(d.amount_received ?? 0)}</strong> ·{" "}
                {d.status}
              </p>
              <p>Deductions: {money(d.deductions ?? 0)}</p>
              <p>
                Refund: <strong>{money(d.refund_amount ?? 0)}</strong>
              </p>
              {deductions?.data?.map((x) => (
                <div className="rate-row" key={x.id}>
                  <span>
                    {x.reason} · {money(x.amount)}
                  </span>
                  {d.status === "held" && (
                    <ActionForm
                      action={removeDeductionAction}
                      submit="Remove"
                      danger
                    >
                      <input type="hidden" name="deduction_id" value={x.id} />
                    </ActionForm>
                  )}
                </div>
              ))}
              {d.status === "held" && (
                <>
                  <ActionForm action={deductionAction} submit="Add deduction">
                    <input type="hidden" name="deposit_id" value={d.id!} />
                    <Field label="Deduction amount" name="deduction_amount">
                      <input
                        id="deduction_amount"
                        name="amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                      />
                    </Field>
                    <Field label="Reason" name="deduction_reason">
                      <textarea
                        id="deduction_reason"
                        name="reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </Field>
                  </ActionForm>
                  {t.move_out_date ? (
                    <ActionForm
                      action={settleDepositAction}
                      submit="Settle deposit"
                    >
                      <input type="hidden" name="deposit_id" value={d.id!} />
                      <Field label="Settlement date" name="settled_on">
                        <input
                          id="settled_on"
                          name="settled_on"
                          type="date"
                          defaultValue={today}
                          max={today}
                          required
                        />
                      </Field>
                      <label className="checkbox">
                        <input name="confirmed" type="checkbox" required />I
                        have paid the computed refund (if any) and checked the
                        deductions.
                      </label>
                    </ActionForm>
                  ) : (
                    <p className="hint">
                      Complete checkout before settling the deposit.
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </Panel>
        {!t.move_out_date && (
          <Panel
            title="Tenancy rent override"
            description="Sets a fixed monthly override from an unissued date. Existing receipts and dues remain unchanged."
          >
            <ActionForm action={overrideAction} submit="Set rent override">
              <input type="hidden" name="tenancy_id" value={id} />
              <Field label="Monthly rent (INR)" name="override_amount">
                <input
                  id="override_amount"
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </Field>
              <Field label="Effective from" name="effective">
                <input
                  id="effective"
                  name="effective"
                  type="date"
                  min={today}
                  defaultValue={today}
                  required
                />
              </Field>
            </ActionForm>
          </Panel>
        )}
      </div>
      <div className="content-grid">
        {(["move_in", "move_out"] as const).map((kind) => {
          const c = checklists.data.find((c) => c.kind === kind);
          return (
            <Panel
              key={kind}
              title={
                kind === "move_in" ? "Move-in checklist" : "Move-out checklist"
              }
              description={
                c?.completed_at
                  ? "Completed " + dateLabel(c.completed_at.slice(0, 10))
                  : "Save conditions and attach private photos."
              }
            >
              <ActionForm action={checklistAction} submit="Save checklist">
                <input type="hidden" name="tenancy_id" value={id} />
                <input type="hidden" name="kind" value={kind} />
                {checklistLabels.map((label, i) => {
                  const row = items?.data?.find(
                    (x) => x.checklist_id === c?.id && x.item === label,
                  );
                  return (
                    <fieldset key={label}>
                      <legend>{label}</legend>
                      <select
                        aria-label={label + " condition"}
                        name={"condition_" + i}
                        defaultValue={row?.condition ?? "good"}
                      >
                        {["good", "damaged", "missing", "not_applicable"].map(
                          (x) => (
                            <option key={x} value={x}>
                              {x.replaceAll("_", " ")}
                            </option>
                          ),
                        )}
                      </select>
                      <textarea
                        name={"notes_" + i}
                        aria-label={label + " notes"}
                        maxLength={1000}
                        defaultValue={row?.notes ?? ""}
                        placeholder="Condition notes"
                      />
                    </fieldset>
                  );
                })}
                <label>
                  General notes
                  <textarea
                    name="notes"
                    maxLength={4000}
                    defaultValue={c?.notes ?? ""}
                  />
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    name="complete"
                    defaultChecked={!!c?.completed_at}
                  />
                  Checklist completed
                </label>
              </ActionForm>
              {c && (
                <>
                  <hr />
                  <PhotoUpload checklistId={c.id} />
                  {photos?.data
                    ?.filter((p) => p.checklist_id === c.id)
                    .map((p, i) => (
                      <p key={p.id}>
                        <a
                          className="text-link"
                          href={"/api/checklist-photos/" + p.id}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View private photo {i + 1} (60-second link)
                        </a>
                      </p>
                    ))}
                </>
              )}
            </Panel>
          );
        })}
      </div>
      <Panel
        title="Rules acceptance"
        description="Record only the resident’s actual acceptance. Versions and acceptance records cannot be edited."
      >
        <Link className="text-link" href="/rules">
          Read rules documents →
        </Link>
        {rules.data
          .filter((r) => r.effective_on <= today)
          .map((r) => {
            const accepted = acceptances.data.find(
              (a) => a.rules_version_id === r.id,
            );
            return (
              <div className="panel" key={r.id}>
                <h3>Version {r.version}</h3>
                {accepted ? (
                  <p>Accepted {dateLabel(accepted.accepted_on)}</p>
                ) : (
                  <ActionForm
                    action={acceptRulesAction}
                    submit="Record acceptance"
                  >
                    <input type="hidden" name="tenancy_id" value={id} />
                    <input type="hidden" name="rules_version_id" value={r.id} />
                    <input
                      name="accepted_on"
                      aria-label="Acceptance date"
                      type="date"
                      required
                      max={t.move_out_date ?? today}
                      min={
                        t.move_in_date > r.effective_on
                          ? t.move_in_date
                          : r.effective_on
                      }
                      defaultValue={t.move_out_date ?? today}
                    />
                    <label className="checkbox">
                      <input name="confirmed" type="checkbox" required />
                      The resident accepted this version on the selected date.
                    </label>
                  </ActionForm>
                )}
              </div>
            );
          })}
        {!rules.data.length && (
          <p>No rules version has been published yet.</p>
        )}
      </Panel>
    </>
  );
}
