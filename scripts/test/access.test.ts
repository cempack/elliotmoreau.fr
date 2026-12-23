/**
 * Who can get into the admin: signing a device out really ends its session,
 * and no passkey that Elliot needs can be removed.
 *
 *   npx tsx --conditions=react-server --test scripts/test/access.test.ts
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "emos-access-"));
Object.assign(process.env, { DATABASE_PATH: path.join(dir, "test.db"), SITE_URL: "https://elliotmoreau.fr" });

let auth: typeof import("../../src/server/auth");
let db: typeof import("../../src/server/db").db;

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 Version/19.2 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0 Safari/537.36";
const hash = (c: string) => c.repeat(64);
const here = { idHash: hash("a"), passkeyId: "mine", createdAt: "", expiresAt: 0, hardExpiresAt: 0 };

before(async () => {
  auth = await import("../../src/server/auth");
  ({ db } = await import("../../src/server/db"));
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

beforeEach(() => {
  const d = db();
  d.exec("DELETE FROM admin_sessions; DELETE FROM admin_passkeys");
  const now = new Date().toISOString();
  const later = Date.now() + 3_600_000;
  const key = d.prepare("INSERT INTO admin_passkeys (id, public_key, counter, transports, name, created_at, backed_up) VALUES (?, ?, 0, '[]', ?, ?, 0)");
  key.run("mine", Buffer.from("k1"), "Mac", now);
  key.run("other", Buffer.from("k2"), "iPhone", now);
  const session = d.prepare(
    "INSERT INTO admin_sessions (id_hash, passkey_id, created_at, last_seen_at, expires_at, hard_expires_at, ua, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, '')",
  );
  session.run(hash("b"), "other", now, now, later, later, IPHONE);
  session.run(hash("a"), "mine", now, now, later, later, MAC);
  session.run(hash("c"), "other", now, now, later, later, IPHONE);
});

test("this device comes first, and says so", () => {
  const list = auth.listSessions(here.idHash);
  assert.equal(list.length, 3);
  assert.deepEqual([list[0].device, list[0].current, list[1].current], ["Mac · Chrome", true, false]);
});

test("signing a device out ends that session only", () => {
  assert.equal(auth.revokeSession(hash("b").slice(0, 16)), "iPhone · Safari");
  assert.deepEqual(auth.listSessions(here.idHash).map((s) => s.id), [hash("a").slice(0, 16), hash("c").slice(0, 16)]);
  assert.equal(auth.revokeSession(hash("b").slice(0, 16)), null);
  assert.equal(auth.revokeSession("%"), null);
});

test("signing out the others keeps this one", () => {
  assert.equal(auth.revokeOtherSessions(here), 2);
  assert.deepEqual(auth.listSessions(here.idHash).map((s) => s.current), [true]);
});

test("removing a passkey signs out what it opened", () => {
  assert.equal(auth.revokePasskey("other", here.passkeyId), "ok");
  assert.equal(auth.listSessions(here.idHash).length, 1);
});

test("the passkey in use stays, and so does the last one", () => {
  assert.equal(auth.revokePasskey("mine", "mine"), "current");
  assert.equal(auth.revokePasskey("other", "mine"), "ok");
  assert.equal(auth.revokePasskey("mine", null), "last");
  assert.deepEqual(auth.listPasskeys("mine").map((k) => [k.id, k.current]), [["mine", true]]);
});
