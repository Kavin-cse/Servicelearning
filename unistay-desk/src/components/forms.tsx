"use client";
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/actions";
export function SubmitButton({
  children = "Save changes",
  className = "button primary",
}: {
  children?: ReactNode;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending}>
      {pending ? "Saving…" : children}
    </button>
  );
}
export function ActionForm({
  action,
  children,
  submit = "Save changes",
  className = "",
  danger = false,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children?: ReactNode;
  submit?: string;
  className?: string;
  danger?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className={`form-stack ${className}`}>
      {children}
      <FormMessages state={state} />
      <div>
        <SubmitButton className={`button ${danger ? "danger" : "primary"}`}>
          {submit}
        </SubmitButton>
      </div>
    </form>
  );
}
export function FormMessages({ state }: { state: FormState }) {
  return (
    <>
      {state.error && (
        <div className="message error" role="alert">
          {state.error}
        </div>
      )}
      {state.fieldErrors && (
        <ul className="field-errors" role="alert">
          {Object.entries(state.fieldErrors).map(([field, errors]) =>
            errors?.map((e) => (
              <li key={field + e}>
                {field.replaceAll("_", " ")}: {e}
              </li>
            )),
          )}
        </ul>
      )}
      {state.success && (
        <div className="message success" role="status">
          {state.success}
        </div>
      )}
    </>
  );
}
