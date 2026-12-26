// Run on a trusted machine with writes paused and an encrypted destination.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { assertLocalDemo } from "./demo/guard.mjs";

const [mode, directory] = process.argv.slice(2);
const buckets = ["checklist-photos", "id-proofs"];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const filename = (index) => join(directory, String(index) + ".bin");
const manifest = () => join(directory, "manifest.json");
const validPath = (path) =>
  typeof path === "string" &&
  path
    .split("/")
    .every(
      (part) => /^[A-Za-z0-9_.-]+$/.test(part) && part !== "." && part !== "..",
    );
function check(ok) {
  if (!ok) throw new Error("Backup validation failed");
}
async function* paths(bucket, prefix = "") {
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket.list(prefix, {
      limit: 100,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    check(!error && data);
    for (const item of data) {
      const path = prefix ? prefix + "/" + item.name : item.name;
      check(validPath(path));
      if (item.id) yield path;
      else yield* paths(bucket, path);
    }
    if (data.length < 100) break;
  }
}
async function download(bucket, path) {
  const { data, error } = await bucket.download(path);
  check(
    !error &&
      data?.size &&
      ["image/jpeg", "image/png", "image/webp"].includes(data.type),
  );
  return { bytes: Buffer.from(await data.arrayBuffer()), type: data.type };
}
async function main() {
  check(directory && ["export", "verify", "restore-local"].includes(mode));
  const restore = mode === "restore-local";
  let storage;
  if (mode !== "verify") {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (restore) {
      assertLocalDemo(url, process.env.DEMO_CONFIRM);
      check(process.env.RESTORE_EMPTY_BUCKETS === "yes");
    }
    const origin = new URL(url);
    check(
      origin.origin === url &&
        (origin.protocol === "https:" ||
          ["127.0.0.1", "localhost"].includes(origin.hostname)),
    );
    storage = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, redirect: "error" }),
      },
    }).storage;
    for (const name of buckets) {
      const { data, error } = await storage.getBucket(name);
      check(!error && data?.public === false);
      if (restore)
        for await (const path of paths(storage.from(name))) check(!path);
    }
  }
  if (mode === "export") {
    await mkdir(directory, { mode: 0o700 });
    const objects = [];
    for (const name of buckets) {
      const bucket = storage.from(name);
      for await (const path of paths(bucket)) {
        const { bytes, type } = await download(bucket, path);
        await writeFile(filename(objects.length), bytes, {
          mode: 0o600,
          flag: "wx",
        });
        objects.push({
          name,
          path,
          type,
          size: bytes.length,
          sha256: hash(bytes),
        });
      }
    }
    await writeFile(manifest(), JSON.stringify({ buckets, objects }, null, 2), {
      mode: 0o600,
      flag: "wx",
    });
  }
  const record = JSON.parse(await readFile(manifest(), "utf8"));
  check(
    JSON.stringify(record.buckets) === JSON.stringify(buckets) &&
      Array.isArray(record.objects),
  );
  const seen = new Set();
  for (const [i, item] of record.objects.entries()) {
    const bytes = await readFile(filename(i));
    check(
      buckets.includes(item.name) &&
        validPath(item.path) &&
        ["image/jpeg", "image/png", "image/webp"].includes(item.type) &&
        bytes.length === item.size &&
        hash(bytes) === item.sha256,
    );
    seen.add(item.name + "/" + item.path);
    check(seen.size === i + 1);
  }
  if (restore)
    for (const [i, item] of record.objects.entries()) {
      const bucket = storage.from(item.name);
      const bytes = await readFile(filename(i));
      check(hash(bytes) === item.sha256);
      const { error } = await bucket.upload(item.path, bytes, {
        contentType: item.type,
        upsert: false,
        cacheControl: "0",
      });
      check(
        !error &&
          hash((await download(bucket, item.path)).bytes) === item.sha256,
      );
    }
  console.log(
    mode,
    "verified",
    seen.size,
    "private objects across both buckets.",
  );
}
main().catch(() => {
  console.error(
    "Private object operation failed. Check mode, private buckets, credentials, paths and manifest. Treat partial output as incomplete.",
  );
  process.exitCode = 1;
});
