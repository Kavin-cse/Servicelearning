import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { assertLocalDemo, demoEmails, demoUserId } from "./guard.mjs";
import { sql } from "./database.mjs";

const confirmation = process.env.DEMO_CONFIRM;
try {
  try {
    process.loadEnvFile(".env.local");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const url = assertLocalDemo(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    confirmation,
  );
  const mode = process.argv[2];
  if (!["seed", "reset"].includes(mode))
    throw new Error("Use demo:seed or demo:reset.");
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error(
      "Run in an interactive terminal; do not redirect or record demo credentials.",
    );
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key)
    throw new Error(
      "Set the local server-only service-role key in .env.local.",
    );
  const admin = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        }),
    },
  });
  const script = async (name) =>
    readFile(
      new URL(`../../supabase/demo/${name}.sql`, import.meta.url),
      "utf8",
    );
  if (mode === "seed") {
    sql(await script("preflight"));
    const { data, error } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1,
    });
    if (error || data.users.length)
      throw new Error(
        "Local Auth must be reachable and empty before demo seeding.",
      );
    const users = [];
    let committed = false;
    try {
      for (const email of demoEmails) {
        const password = "Demo!9aA-" + randomBytes(18).toString("base64url");
        const created = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });
        if (created.error || !created.data.user)
          throw new Error("Could not create a local demo account.");
        users.push({ id: demoUserId(created.data.user.id), email, password });
      }
      sql(await script("demo-seed"), {
        admin_id: users[0].id,
        warden_id: users[1].id,
      });
      committed = true;
      console.log(
        "Local demo created: 29 fake residents, 40 beds, 28 occupied; one notice, transfer and checkout.",
      );
      console.log(
        "Save these local-only passwords privately now. They are displayed once and never written to a file:",
      );
      for (const user of users) console.log(`${user.email}  ${user.password}`);
      console.log(
        "Do not load this dataset into the owner's database. Do not enroll demo TOTP during the presentation.",
      );
    } catch (error) {
      if (!committed) {
        // If SQL commit succeeded but its response was lost, preserve referenced users.
        const marker = sql(
          "select to_regclass('unistay_demo.marker') is not null;",
        );
        if (marker === "f")
          for (const user of users) await admin.auth.admin.deleteUser(user.id);
      }
      throw error;
    }
  } else {
    const marker = sql(
      "select to_regclass('unistay_demo.marker') is not null;",
    );
    if (marker !== "t")
      throw new Error("No local demo marker. Refusing to remove anything.");
    const ids = sql(
      "select admin_id || ',' || warden_id from unistay_demo.marker;",
    ).split(",");
    const adminId = demoUserId(ids[0]);
    const wardenId = demoUserId(ids[1]);
    for (const [index, id] of [adminId, wardenId].entries()) {
      const result = await admin.auth.admin.getUserById(id);
      if (result.error && result.error.status !== 404)
        throw new Error("Unable to verify local demo account ownership.");
      if (result.data.user && result.data.user.email !== demoEmails[index])
        throw new Error(
          "Account no longer matches its demo identity; refusing cleanup.",
        );
    }
    sql(await script("demo-reset"), { admin_id: adminId, warden_id: wardenId });
    for (const id of [wardenId, adminId]) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && error.status !== 404)
        throw new Error(
          "Demo records removed, but Auth cleanup failed. Keep the marker and rerun demo:reset after fixing local Auth.",
        );
    }
    sql("drop table unistay_demo.marker; drop schema unistay_demo;");
    console.log(
      "Original demo records and accounts removed. The 48 rooms and real seed remain. No hosted project was contacted.",
    );
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Demo operation failed.",
  );
  process.exitCode = 1;
}
