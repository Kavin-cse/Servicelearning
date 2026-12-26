import { spawnSync } from "node:child_process";
import { demoPort, demoUserId } from "./guard.mjs";
export function sql(statement, ids = {}) {
  const args = [
    "-X",
    "--no-password",
    "--quiet",
    "--tuples-only",
    "--no-align",
    "--set=ON_ERROR_STOP=1",
    "--host=127.0.0.1",
    `--port=${demoPort(process.env.DEMO_DB_PORT)}`,
    "--username=postgres",
    "--dbname=postgres",
  ];
  for (const [key, id] of Object.entries(ids)) {
    if (!["admin_id", "warden_id"].includes(key))
      throw new Error("Unknown SQL argument.");
    args.push(`--set=${key}=${demoUserId(id)}`);
  }
  const result = spawnSync("psql", args, {
    input: "set lock_timeout='5s'; set statement_timeout='60s';\n" + statement,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    // Do not inherit PGHOST/service options that could redirect the connection.
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      PGPASSWORD: process.env.DEMO_DB_PASSWORD ?? "postgres",
      PGSSLMODE: "disable",
      PGCONNECT_TIMEOUT: "5",
    },
  });
  if (result.error?.code === "ENOENT")
    throw new Error("psql is missing. Install postgresql-client.");
  if (result.status !== 0)
    throw new Error(
      "Local demo SQL failed safely. Check local Supabase, migrations and that this database is empty or contains only its original demo fixtures. No SQL error data is printed.",
    );
  return result.stdout.trim();
}
