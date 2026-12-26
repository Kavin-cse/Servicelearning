import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
const db = new PGlite({ extensions: { btree_gist } });
const admin = "a3000000-0000-4000-8000-000000000001";
const warden = "a3000000-0000-4000-8000-000000000002";
const fixture = async (name) =>
  (await readFile(`supabase/demo/${name}.sql`, "utf8"))
    .replaceAll(":'admin_id'", `'${admin}'`)
    .replaceAll(":'warden_id'", `'${warden}'`);
async function rejected(statement) {
  await assert.rejects(db.exec(statement));
  await db.exec("rollback");
}
try {
  await db.exec(await readFile("scripts/test-platform.sql", "utf8"));
  for (const file of (await readdir("supabase/migrations")).sort())
    if (file.endsWith(".sql"))
      await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  await db.exec(await readFile("supabase/seed.sql", "utf8"));
  await db.exec(await fixture("preflight"));
  await db.exec(
    `select set_config('request.jwt.claims','{"aal":"aal2"}',false); update public.settings set enforce_admin_mfa=true;`,
  );
  await db.exec(
    `insert into auth.users(id,email) values('${admin}','demo-admin@unistay.invalid'),('${warden}','demo-warden@unistay.invalid')`,
  );
  await db.exec(await fixture("demo-seed"));
  const count = async (table) =>
    Number((await db.query(`select count(*) as n from ${table}`)).rows[0].n);
  assert.equal(
    (await db.query("select enforce_admin_mfa from public.settings")).rows[0]
      .enforce_admin_mfa,
    false,
  );
  assert.equal(await count("public.residents"), 29);
  assert.equal(await count("public.beds"), 40);
  assert.equal(await count("public.bed_status where status <> 'vacant'"), 28);
  assert.equal(await count("public.vacate_requests where status='open'"), 1);
  assert.equal(await count("public.bed_allocations"), 30);
  assert.equal(
    await count("public.tenancies where move_out_date is not null"),
    1,
  );
  await rejected(await fixture("preflight"));
  await rejected(await fixture("demo-seed"));
  await db.exec(
    "update public.residents set name='Real Person' where name='Demo Resident 01'",
  );
  await rejected(await fixture("demo-reset"));
  assert.equal(await count("public.residents"), 29);
  await db.exec(
    "update public.residents set name='Demo Resident 01' where name='Real Person'",
  );
  await db.exec(
    "begin; insert into public.rent_dues(tenancy_id,period_start,period_end,due_date,amount) select id,current_date,current_date+30,current_date+5,9000 from public.tenancies limit 1;",
  );
  await rejected(await fixture("demo-reset"));
  assert.equal(await count("public.residents"), 29);
  assert.equal(await count("public.rent_dues"), 0);
  await db.exec(await fixture("demo-reset"));
  assert.equal(
    (await db.query("select enforce_admin_mfa from public.settings")).rows[0]
      .enforce_admin_mfa,
    true,
  );
  assert.equal(await count("public.residents"), 0);
  assert.equal(await count("public.beds"), 0);
  assert.equal(await count("public.staff_profiles"), 0);
  assert.equal(await count("public.rooms"), 48);
  // Auth removal is intentionally not simulated as a real Admin API verification.
  await db.exec(
    `delete from auth.users where id in('${admin}','${warden}'); drop table unistay_demo.marker; drop schema unistay_demo;`,
  );
  await db.exec(await fixture("preflight"));
  console.log(
    "PASS: demo seed/reset SQL, 70% occupancy, history and mixed-data refusal (PGlite; Auth API not tested).",
  );
} catch (error) {
  console.error("Demo fixture test failed:", error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
