import Link from "next/link";
import {
  Building2,
  ShieldCheck,
  BedDouble,
  Users,
  ArrowRightLeft,
} from "lucide-react";
import { ActionForm } from "@/components/forms";
import { loginAction } from "@/app/actions/auth";
import { isConfigured } from "@/lib/env";
export const metadata = { title: "Staff sign in" };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const ready = isConfigured();
  return (
    <main id="main" className="auth-layout">
      <section className="auth-story">
        <Link className="brand inverse" href="/">
          <span className="brand-mark">
            <Building2 size={23} />
          </span>
          <span>UniStay Desk</span>
        </Link>
        <div className="story-content">
          <span className="eyebrow">
            A LITTLE MORE ORDER. A BETTER EVERYDAY.
          </span>
          <h1>
            Good stays start
            <br />
            behind the desk.
          </h1>
          <p>
            One calm workspace for your residents,
            <br className="desktop-only" /> rooms and daily operations.
          </p>
          <div className="story-features">
            <span>
              <Users size={19} />
              Know your residents
            </span>
            <span>
              <BedDouble size={19} />
              Keep every bed in view
            </span>
            <span>
              <ArrowRightLeft size={19} />
              Make move-ins simple
            </span>
          </div>
        </div>
        <div className="story-footer">
          <span>UNISTAY BOYS PG</span>
          <span>Kanmanike, Bengaluru</span>
        </div>
        <div className="story-decoration" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-card">
          <div className="auth-icon">
            <ShieldCheck size={25} />
          </div>
          <p className="eyebrow">STAFF ACCESS</p>
          <h2>Welcome back.</h2>
          <p className="muted">Sign in to manage your UniStay workspace.</p>
          {reason === "access" && (
            <div className="message error">
              Your account does not have active staff access. Contact the owner.
            </div>
          )}
          {ready ? (
            <ActionForm action={loginAction} submit="Sign in to workspace">
              <div className="field">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  required
                  maxLength={128}
                />
              </div>
            </ActionForm>
          ) : (
            <div className="message info">
              <strong>Connect your local Supabase project</strong>
              <p>The sign-in form becomes available after environment setup.</p>
              <Link className="text-link" href="/setup">
                View setup steps →
              </Link>
            </div>
          )}
          <p className="auth-note">
            Accounts are created by the owner. Residents do not have logins.
          </p>
          <div className="auth-divider" />
          <p className="small muted">
            Need account help? Contact the PG owner.
          </p>
        </div>
        <span className="auth-bottom">
          PRIVATE BY DESIGN · BUILT FOR UNISTAY
        </span>
      </section>
    </main>
  );
}
