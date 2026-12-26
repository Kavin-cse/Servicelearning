import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

// Real PostgreSQL SQL/RLS semantics, with only Supabase-owned auth/storage
// interfaces stubbed. HTTP Auth, Storage and parallel sessions need local QA.
const db = new PGlite({ extensions: { btree_gist } });
try {
  await db.exec(
    await readFile(new URL("./test-platform.sql", import.meta.url), "utf8"),
  );
  const root = new URL("../supabase/", import.meta.url);
  for (const name of (await readdir(new URL("migrations/", root)))
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    await db.exec(await readFile(new URL(`migrations/${name}`, root), "utf8"));
    console.log(`Applied ${name}`);
  }
  await db.exec(await readFile(new URL("seed.sql", root), "utf8"));
  await db.exec(await readFile(new URL("seed.sql", root), "utf8"));
  console.log("Seed applied twice (idempotency check).");
  let assertions = 0;
  for (const name of (await readdir(new URL("tests/", root)))
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    const results = await db.exec(
      await readFile(new URL("tests/" + name, root), "utf8"),
    );
    for (const result of results) {
      for (const row of result.rows ?? []) {
        if (typeof row.check_result === "string") {
          assertions++;
          console.log(row.check_result);
        }
      }
    }
  }
  console.log(
    `PASS: ${assertions} database assertions. Test transaction rolled back.`,
  );
} catch (error) {
  console.error("Database tests failed:", error.message);
  if (error.where) console.error(error.where);
  if (error.query) console.error(error.query.slice(0, 1200));
  process.exitCode = 1;
} finally {
  await db.close();
}
