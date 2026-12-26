import { readFile, readdir, writeFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
const db = new PGlite({ extensions: { btree_gist } });
const sql = (path) => readFile(new URL(path, import.meta.url), "utf8");
const tsType = (t) =>
  [
    "uuid",
    "text",
    "date",
    "timestamp with time zone",
    "character varying",
  ].includes(t)
    ? "string"
    : [
          "smallint",
          "integer",
          "bigint",
          "numeric",
          "real",
          "double precision",
        ].includes(t)
      ? "number"
      : t === "boolean"
        ? "boolean"
        : t === "jsonb" || t === "json"
          ? "Json"
          : t === "void"
            ? "undefined"
            : t.endsWith("[]")
              ? `${tsType(t.slice(0, -2))}[]`
              : "unknown";
try {
  await db.exec(await sql("./test-platform.sql"));
  for (const name of (
    await readdir(new URL("../supabase/migrations/", import.meta.url))
  ).sort())
    await db.exec(await sql("../supabase/migrations/" + name));
  const { rows: tables } = await db.query(
    "select table_name,table_type from information_schema.tables where table_schema='public' order by table_name",
  );
  let text =
    "// Generated from the checked-in migrations by scripts/generate-types.mjs.\nexport type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];\nexport type Database = { public: {\n";
  for (const kind of ["Tables", "Views"]) {
    text += `${kind}: {\n`;
    for (const t of tables.filter(
      (t) => (kind === "Tables") === (t.table_type === "BASE TABLE"),
    )) {
      const { rows: cols } = await db.query(
        "select column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema=$1 and table_name=$2 order by ordinal_position",
        ["public", t.table_name],
      );
      text += `"${t.table_name}": {\n`;
      for (const shape of kind === "Tables"
        ? ["Row", "Insert", "Update"]
        : ["Row"]) {
        text += `${shape}: {\n`;
        for (const c of cols)
          text += `"${c.column_name}"${shape === "Update" || (shape === "Insert" && (c.column_default !== null || c.is_nullable === "YES")) ? "?" : ""}: ${tsType(c.data_type)}${c.is_nullable === "YES" ? " | null" : ""};\n`;
        text += "};\n";
      }
      text += "Relationships: [];\n};\n";
    }
    text += "};\n";
  }
  const { rows: funcs } =
    await db.query(`select p.oid,p.proname,p.pronargdefaults,p.proretset,pg_catalog.format_type(p.prorettype,null) as result,
 (select jsonb_agg(jsonb_build_object('name',p.proargnames[a.i],'type',pg_catalog.format_type(a.typ,null),'mode',coalesce(p.proargmodes[a.i],'i')) order by a.i)
 from unnest(coalesce(p.proallargtypes,p.proargtypes::oid[])) with ordinality a(typ,i)) as args
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by p.proname`);
  text += "Functions: {\n";
  for (const f of funcs) {
    const args = f.args ?? [];
    const inputs = args.filter((a) => a.mode === "i");
    const outputs = args.filter((a) => a.mode === "t" || a.mode === "o");
    text += `"${f.proname}": { Args: {`;
    inputs.forEach(
      (a, i) =>
        (text += `"${a.name}"${i >= inputs.length - f.pronargdefaults ? "?" : ""}: ${tsType(a.type)}${i >= inputs.length - f.pronargdefaults ? " | null" : ""};`),
    );
    text += "}; Returns: ";
    text += outputs.length
      ? "{" +
        outputs.map((a) => `"${a.name}":${tsType(a.type)};`).join("") +
        "}[]"
      : f.result === "payments"
        ? 'Database["public"]["Tables"]["payments"]["Row"]'
        : tsType(f.result) + (f.proretset ? "[]" : "");
    text += "; };\n";
  }
  text +=
    "}; Enums: { [_ in never]: never }; CompositeTypes: { [_ in never]: never }; }; };\n";
  await writeFile(
    new URL("../src/types/database.generated.ts", import.meta.url),
    text,
  );
  console.log("Generated database types from migrations.");
} finally {
  await db.close();
}
