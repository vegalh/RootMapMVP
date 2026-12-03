// Ask RootMap's daily limit (supabase/migrations/20261202000100_suggestion_requests.sql) against the local stack:
// 20 requests a day per visitor, then false; other visitors unaffected; the table itself closed to the API.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import type pg from "pg";
import { anonClient, dbConnection } from "./helpers.ts";

let db: pg.Client;
const visitor = () => createHash("sha256").update(randomUUID()).digest("hex");
const take = async (v: string) => {
  const { data, error } = await anonClient().rpc("take_suggestion_slot", { p_visitor: v });
  assert.equal(error, null);
  return data as boolean;
};

before(async () => { db = await dbConnection(); });
after(async () => { await db.end(); });

describe("take_suggestion_slot", () => {
  it("allows 20 requests a day, refuses the 21st, and leaves other visitors alone", async () => {
    const v = visitor();
    for (let i = 0; i < 20; i++) assert.equal(await take(v), true, `request ${i + 1}`);
    assert.equal(await take(v), false);
    assert.equal(await take(visitor()), true);
    const { rows } = await db.query("select count(*)::int n from public.suggestion_requests where visitor = $1", [v]);
    assert.equal(rows[0].n, 20);
  });

  it("counts only today (UTC): yesterday's requests don't use today's slots", async () => {
    const v = visitor();
    await db.query("insert into public.suggestion_requests (visitor, created_at) select $1, date_trunc('day', now() at time zone 'utc') at time zone 'utc' - interval '1 hour' from generate_series(1, 20)", [v]);
    assert.equal(await take(v), true);
  });

  it("refuses a visitor that isn't a SHA-256 hex hash", async () => {
    const { error } = await anonClient().rpc("take_suggestion_slot", { p_visitor: "192.168.0.1" });
    assert.ok(error);
  });

  it("the table can't be read or written through the API", async () => {
    const client = anonClient();
    const read = await client.from("suggestion_requests").select("*");
    assert.ok(read.error || (read.data ?? []).length === 0);
    const write = await client.from("suggestion_requests").insert({ visitor: visitor() });
    assert.ok(write.error);
  });
});
