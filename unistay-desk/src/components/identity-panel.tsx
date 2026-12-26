"use client";
import { useActionState, useEffect, useState } from "react";
import {
  saveIdentityAction,
  revealIdentityAction,
  removeIdentityAction,
  type IdentityState,
} from "@/app/actions/identity";
import { ActionForm, FormMessages, SubmitButton } from "@/components/forms";
export function IdentityPanel({
  residentId,
  stored,
  enabled,
}: {
  residentId: string;
  stored: boolean;
  enabled: boolean;
}) {
  const [state, reveal] = useActionState<IdentityState, FormData>(
    revealIdentityAction,
    {},
  );
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (state.revealed) {
      setVisible(true);
      const timer = setTimeout(() => setVisible(false), 30000);
      return () => clearTimeout(timer);
    }
  }, [state]);
  return (
    <div className="form-stack">
      <p className="privacy-note">
        Full ID storage is optional and encrypted. Reveal hides after 30
        seconds; avoid displaying it around others.
      </p>
      {stored ? (
        <>
          <form action={reveal} className="form-stack">
            <input type="hidden" name="residentId" value={residentId} />
            <FormMessages state={state} />
            {visible && state.revealed ? (
              <div className="identity-reveal">
                <code>{state.revealed}</code>
                <button
                  className="button secondary small-button"
                  type="button"
                  onClick={() => setVisible(false)}
                >
                  Hide
                </button>
              </div>
            ) : (
              <div>
                <SubmitButton>Reveal full ID</SubmitButton>
              </div>
            )}
          </form>
          <ActionForm
            action={removeIdentityAction}
            submit="Remove stored full ID"
            danger
          >
            <input type="hidden" name="residentId" value={residentId} />
          </ActionForm>
        </>
      ) : enabled ? (
        <ActionForm action={saveIdentityAction} submit="Encrypt and save">
          <input type="hidden" name="residentId" value={residentId} />
          <div className="field">
            <label htmlFor="full-number">Optional full ID number</label>
            <input
              id="full-number"
              name="number"
              type="password"
              minLength={5}
              maxLength={40}
              autoComplete="off"
              required
            />
          </div>
        </ActionForm>
      ) : (
        <p className="muted">
          Full-ID storage is off. Only the final four characters are retained.
        </p>
      )}
    </div>
  );
}
