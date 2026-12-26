"use client";
import { useActionState } from "react";
import {
  enrollMfaAction,
  verifyMfaAction,
  type MfaState,
} from "@/app/actions/auth";
import { ActionForm, FormMessages, SubmitButton } from "@/components/forms";
export function MfaChallenge({ factorId }: { factorId: string }) {
  return (
    <ActionForm action={verifyMfaAction} submit="Verify and continue">
      <input type="hidden" name="factorId" value={factorId} />
      <div className="field">
        <label htmlFor="code">Authenticator code</label>
        <input
          id="code"
          name="code"
          className="code-input"
          inputMode="numeric"
          pattern="[0-9]{6}"
          minLength={6}
          maxLength={6}
          autoComplete="one-time-code"
          required
          autoFocus
          placeholder="000000"
        />
      </div>
    </ActionForm>
  );
}
export function MfaEnrollment() {
  const [state, action] = useActionState<MfaState, FormData>(
    enrollMfaAction,
    {},
  );
  if (state.factorId && state.qrCode)
    return (
      <div className="form-stack">
        <p>
          Scan this code with your authenticator app, then enter its six-digit
          code.
        </p>
        <img
          className="qr"
          width={200}
          height={200}
          src={
            state.qrCode.startsWith("data:")
              ? state.qrCode
              : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(state.qrCode)}`
          }
          alt="Authenticator enrollment QR code"
        />
        <details>
          <summary>Enter the setup key manually</summary>
          <code className="secret-key">{state.secret}</code>
          <p className="hint">
            Keep this key private. Store a recovery copy securely.
          </p>
        </details>
        <MfaChallenge factorId={state.factorId} />
      </div>
    );
  return (
    <form action={action} className="form-stack">
      <p className="muted">
        Add a second step to your sign-in using a free authenticator app.
      </p>
      <FormMessages state={state} />
      <div>
        <SubmitButton>Set up authenticator</SubmitButton>
      </div>
    </form>
  );
}
