// Ask RootMap (src/lib/ask.ts): the answer is checked before it is shown, the keyword fallback finds something for
// the sentences parents type, and every failure of the request ends in the fallback. No network: fetch is stubbed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { askRootMap, compactCatalog, keywordFallback, questionWords, validateSuggestions, MAX_REASON } from "../../src/lib/ask.ts";
import { findActivity, suitsAge } from "../../src/lib/catalog.ts";

const TWO = 2.3; // a child of about two and a half, like the test families' children
const ids = (list: { id: string }[]) => list.map(a => a.id);
const reply = (status: number, body: unknown): typeof fetch => async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const real = compactCatalog().find(a => suitsAge(findActivity(a.id)!, TWO))!.id;
const tooOld = compactCatalog().find(a => !suitsAge(findActivity(a.id)!, TWO))!.id;

test("ask: only real catalog ids that suit the child's age are kept", () => {
  const out = validateSuggestions({ suggestions: [{ id: "made-up-water-play", reason: "x" }, { id: tooOld, reason: "x" }, { id: real, reason: "Fits." }] }, TWO);
  assert.deepEqual(out.map(s => s.activity.id), [real]);
  assert.equal(out[0].reason, "Fits.");
});

test("ask: duplicates dropped, at most 3, long reasons cut to 140 characters", () => {
  const suited = compactCatalog().filter(a => suitsAge(findActivity(a.id)!, TWO)).slice(0, 5).map(a => a.id);
  const long = "a".repeat(400);
  const out = validateSuggestions({ suggestions: [suited[0], suited[0], ...suited].map(id => ({ id, reason: long })) }, TWO);
  assert.deepEqual(out.map(s => s.activity.id), suited.slice(0, 3));
  assert.ok(out.every(s => s.reason.length <= MAX_REASON));
});

test("ask: answers of the wrong shape give nothing", () => {
  for (const raw of [null, {}, { suggestions: "x" }, { suggestions: [{ id: 3 }] }, []]) assert.deepEqual(validateSuggestions(raw, TWO), []);
});

test("ask: the keyword fallback finds something for full sentences today's search misses", () => {
  for (const q of ["pouring water everywhere", "climbing the bookshelf", "爬书架"]) {
    const found = keywordFallback(q, undefined);
    assert.ok(found.length > 0 && found.length <= 3, q);
  }
  assert.ok(ids(keywordFallback("climbing the bookshelf", undefined)).includes("cushion-mountain"));
  assert.deepEqual(keywordFallback("xyzzy", undefined), []);
});

test("ask: word by word, a sentence about climbing finds the climbing songs for a two-year-old", () => {
  assert.deepEqual(ids(keywordFallback("climbing the bookshelf", TWO)), ["song-11"]);
  assert.ok(ids(keywordFallback("爬书架", TWO)).includes("song-43"));
});

test("ask: the keyword fallback only suggests what suits the child's age", () => {
  for (const a of keywordFallback("pouring water everywhere", TWO)) assert.ok(suitsAge(a, TWO), a.id);
});

test("ask: question words leave out common words and split Chinese into pairs", () => {
  assert.deepEqual(questionWords("He keeps climbing the bookshelf"), ["climb", "bookshelf"]);
  assert.deepEqual(questionWords("她总是爬书架"), ["她总", "总是", "是爬", "爬书", "书架", "爬", "书", "架"]);
});

test("ask: a good answer becomes suggestions", async () => {
  const r = await askRootMap("pouring water everywhere", { years: TWO, lang: "en", url: "https://x.test", fetchImpl: reply(200, { suggestions: [{ id: real, reason: "Pouring with a place to stop." }] }) });
  assert.equal(r.kind, "suggestions");
  assert.deepEqual(r.kind === "suggestions" && r.items.map(s => s.activity.id), [real]);
});

test("ask: a server error, a broken body, a network error or only fake ids fall back", async () => {
  const broken: typeof fetch = async () => new Response("not json", { status: 200 });
  const offline: typeof fetch = async () => { throw new TypeError("Failed to fetch"); };
  for (const fetchImpl of [reply(500, { error: "x" }), broken, offline, reply(200, { suggestions: [{ id: "made-up" }] })]) {
    const r = await askRootMap("pouring water everywhere", { years: TWO, lang: "en", url: "https://x.test", fetchImpl });
    assert.equal(r.kind, "fallback");
    assert.equal(r.kind === "fallback" && r.why, "unavailable");
  }
});

test("ask: the daily limit (429) falls back with its own reason", async () => {
  const r = await askRootMap("pouring water everywhere", { years: TWO, lang: "en", url: "https://x.test", fetchImpl: reply(429, { limited: true }) });
  assert.equal(r.kind === "fallback" && r.why, "limit");
});

test("ask: a slow answer is abandoned at the timeout", async () => {
  const slow: typeof fetch = (_u, init) => new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  const started = Date.now();
  const r = await askRootMap("pouring water everywhere", { years: TWO, lang: "en", url: "https://x.test", timeoutMs: 50, fetchImpl: slow });
  assert.equal(r.kind, "fallback");
  assert.ok(Date.now() - started < 1000);
});

test("ask: sends only the question, the age in months and the language", async () => {
  let sent: unknown;
  const spy: typeof fetch = async (_u, init) => { sent = JSON.parse(String(init?.body)); return new Response("{}", { status: 200 }); };
  await askRootMap("  Maya keeps pouring   water ", { years: TWO, lang: "zh", url: "https://x.test", fetchImpl: spy });
  assert.deepEqual(sent, { question: "Maya keeps pouring water", ageMonths: 27, lang: "zh" });
});

test("ask: ask-api/catalog.json is up to date (npm run ask:catalog)", () => {
  const file = JSON.parse(readFileSync(new URL("../../ask-api/catalog.json", import.meta.url), "utf8"));
  assert.deepEqual(file, compactCatalog());
});
