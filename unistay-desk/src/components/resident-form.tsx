import { ActionForm } from "@/components/forms";
import { Field } from "@/components/ui";
import { saveResidentAction } from "@/app/actions/operations";
import type { Database } from "@/types/database.generated";
type Resident = Database["public"]["Tables"]["residents"]["Row"];
export function ResidentForm({ resident }: { resident?: Resident }) {
  return (
    <ActionForm
      action={saveResidentAction.bind(null, resident?.id ?? null)}
      submit={resident ? "Save resident" : "Create resident"}
    >
      <div className="form-grid">
        <Field label="Full name" name="name" required>
          <input
            id="name"
            name="name"
            required
            maxLength={120}
            autoComplete="name"
            defaultValue={resident?.name}
          />
        </Field>
        <Field
          label="Phone number"
          name="phone"
          hint="10–15 digits; country code optional."
          required
        >
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            maxLength={16}
            autoComplete="tel"
            defaultValue={resident?.phone}
          />
        </Field>
        <Field label="Guardian name" name="guardian_name" required>
          <input
            id="guardian_name"
            name="guardian_name"
            required
            maxLength={120}
            defaultValue={resident?.guardian_name}
          />
        </Field>
        <Field label="Guardian phone" name="guardian_phone" required>
          <input
            id="guardian_phone"
            name="guardian_phone"
            type="tel"
            required
            maxLength={16}
            defaultValue={resident?.guardian_phone}
          />
        </Field>
        <Field label="College or workplace" name="college_or_workplace">
          <input
            id="college_or_workplace"
            name="college_or_workplace"
            maxLength={200}
            defaultValue={resident?.college_or_workplace ?? ""}
          />
        </Field>
        <Field label="ID proof type" name="id_type" required>
          <select
            id="id_type"
            name="id_type"
            defaultValue={resident?.id_type ?? "aadhaar"}
          >
            <option value="aadhaar">Aadhaar</option>
            <option value="passport">Passport</option>
            <option value="driving_licence">Driving licence</option>
            <option value="voter_id">Voter ID</option>
            <option value="other">Other ID</option>
          </select>
        </Field>
        <Field
          label="ID — last four only"
          name="id_last_four"
          hint="Do not enter the full ID number."
          required
        >
          <input
            id="id_last_four"
            name="id_last_four"
            required
            minLength={4}
            maxLength={4}
            pattern="[A-Za-z0-9]{4}"
            autoComplete="off"
            defaultValue={resident?.id_last_four}
          />
        </Field>
      </div>
      <p className="privacy-note">
        Only the ID type and final four characters are stored by default. No
        resident photograph is collected.
      </p>
    </ActionForm>
  );
}
