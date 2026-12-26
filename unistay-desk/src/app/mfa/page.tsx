import { redirect } from "next/navigation";
import { getIdentity } from "@/lib/auth/session";
import { MfaChallenge, MfaEnrollment } from "@/components/mfa";
import { logoutAction } from "@/app/actions/auth";
import { Brand } from "@/components/ui";
export const metadata = { title: "Verify sign-in" };
export default async function MfaPage() {
  const { client, profile } = await getIdentity();
  if (profile.aal === "aal2") redirect("/desk");
  const { data, error } = await client.auth.mfa.listFactors();
  if (error) throw new Error("Unable to load authenticator.");
  const factor = data.totp[0];
  return (
    <main id="main" className="mfa-page">
      <Brand compact />
      <div className="panel">
        <p className="eyebrow">ACCOUNT SECURITY</p>
        <h1>{factor ? "One more step." : "Set up two-step sign-in."}</h1>
        <p className="muted">
          {factor
            ? "Enter the current code from your authenticator app."
            : "Your workspace requires an authenticator for staff access."}
        </p>
        {factor ? <MfaChallenge factorId={factor.id} /> : <MfaEnrollment />}
        <form action={logoutAction}>
          <button className="text-button">Sign out</button>
        </form>
      </div>
    </main>
  );
}
