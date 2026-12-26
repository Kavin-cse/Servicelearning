import { createClient } from "@supabase/supabase-js";
import { password } from "../../src/lib/validation/forms.ts";
import { assertLocalDemo, demoEmails, demoUserId } from "./guard.mjs";
import { sql } from "./database.mjs";
import { hiddenPrompt } from "./terminal.mjs";

async function recover() {
  const [mode, ...extra] = process.argv.slice(2);
  if (extra.length || !["--check", "--change"].includes(mode)) {
    throw new Error();
  }
  const changing = mode === "--change";
  if (changing && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new Error();
  }

  process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (
    url !== "http://127.0.0.1:54321" ||
    (process.env.DEMO_DB_PORT && process.env.DEMO_DB_PORT !== "54322")
  )
    throw new Error();
  assertLocalDemo(url, "local");
  const client = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        }),
    },
  });
  async function verifyAdmin() {
    const id = demoUserId(
      sql(`
      select m.admin_id from unistay_demo.marker m
      join public.staff_profiles s on s.user_id = m.admin_id
      join auth.users u on u.id = m.admin_id
      where s.role = 'admin' and s.enabled
        and u.email = 'demo-admin@unistay.invalid'
        and u.email_confirmed_at is not null
        and (u.banned_until is null or u.banned_until <= now());
    `),
    );
    const { data, error } = await client.auth.admin.getUserById(id);
    if (error || data.user?.id !== id || data.user.email !== demoEmails[0])
      throw new Error();
    return id;
  }
  const id = await verifyAdmin();
  console.log("Verified the existing local demo admin.");
  if (!changing) return;

  console.log(
    "Change only the demo admin password. Use 12–128 characters with uppercase, lowercase, a number and a symbol. Ctrl+C cancels.",
  );
  const next = await hiddenPrompt("New password (hidden): ");
  if (
    !password.safeParse(next).success ||
    next !== (await hiddenPrompt("Repeat password (hidden): "))
  ) {
    console.error(
      "Password requirements or confirmation failed. No change made.",
    );
    process.exitCode = 1;
    return;
  }
  if ((await verifyAdmin()) !== id) throw new Error();
  const { data, error } = await client.auth.admin.updateUserById(id, {
    password: next,
  });
  if (error || data.user?.id !== id) throw new Error();
  console.log(
    "Demo admin password changed. Sign in at http://localhost:3000/login",
  );
}
recover().catch(() => {
  console.error(
    "Recovery could not be confirmed. Check the local demo and use an interactive terminal. Do not reset the database.",
  );
  process.exitCode = 1;
});
