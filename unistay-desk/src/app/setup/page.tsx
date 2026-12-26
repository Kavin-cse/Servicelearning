import { redirect } from "next/navigation";
import Link from "next/link";
import { isConfigured } from "@/lib/env";
export default function Setup() {
  if (isConfigured()) redirect("/login");
  return (
    <main id="main" className="setup-page">
      <p className="eyebrow">LOCAL DEVELOPMENT</p>
      <h1>Connect your workspace.</h1>
      <p className="muted">
        The application is ready for a local Supabase connection. No resident
        data is loaded.
      </p>
      <ol>
        <li>
          Start Docker, then run <code>npm run db:start</code>.
        </li>
        <li>
          For a fresh local database, run <code>npm run db:reset</code>.
        </li>
        <li>
          Copy <code>.env.example</code> to <code>.env.local</code>. Add your
          local Supabase URL and publishable key from CLI status.
        </li>
        <li>
          Set <code>NEXT_PUBLIC_SITE_URL=http://localhost:3000</code> and open
          the app with that exact origin.
        </li>
        <li>Add your server-only service-role key for warden creation.</li>
        <li>
          Create the owner Auth user and run{" "}
          <code>scripts/bootstrap-admin.sql</code>.
        </li>
        <li>
          Restart <code>npm run dev</code>.
        </li>
      </ol>
      <p className="message info">
        Do not run database reset against a database with real records. Public
        signup stays disabled.
      </p>
      <Link href="/login" className="button primary">
        Back to sign in
      </Link>
    </main>
  );
}
