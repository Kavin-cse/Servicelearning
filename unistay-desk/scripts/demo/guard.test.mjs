import test from "node:test";
import assert from "node:assert/strict";
import { assertLocalDemo, demoPort, demoUserId, residentId } from "./guard.mjs";

test("demo guard accepts only explicitly confirmed canonical local origins", () => {
  for (const url of [
    "http://localhost:54321",
    "http://127.0.0.1:54321",
    "http://localhost/",
  ])
    assert.ok(assertLocalDemo(url, "local"));
  for (const flag of [undefined, "", "yes", "LOCAL"])
    assert.throws(() => assertLocalDemo("http://localhost:54321", flag));
});
test("demo guard blocks hosted targets, URL tricks and credential-bearing origins", () => {
  for (const url of [
    undefined,
    "https://project.supabase.co",
    "http://localhost.evil.test",
    "http://127.0.0.1@evil.test",
    "http://evil.test@localhost",
    "http://127.1",
    "http://2130706433",
    "http://0x7f000001",
    "http://[::1]",
    "http://localhost/path",
    "http://localhost?next=https://evil.test",
    "http://localhost#x",
    "file:///tmp/db",
    "http://localhost:99999",
    "http://localhost\\@evil.test",
  ])
    assert.throws(() => assertLocalDemo(url, "local"));
});
test("demo SQL parameters reject malicious IDs and ports", () => {
  assert.equal(demoPort(), 54322);
  assert.equal(demoUserId(residentId(1)), residentId(1));
  for (const value of ["54322 --host=evil", "-1", "70000"])
    assert.throws(() => demoPort(value));
  assert.throws(() => demoUserId("'; delete from residents; --"));
});
