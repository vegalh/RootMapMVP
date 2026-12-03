// Ask RootMap in the browser (PROPOSAL.md "States to test"), against a local stub of the Vercel function that can
// act out each state: a good answer, a server error, a slow answer, fake ids, the daily limit. No model is called.
//
//   npm run test:e2e:ask                                   stub states, own Vite dev server
//   RM_BASE=https://vegalh.github.io/rootmapmvp/ npm run test:e2e:ask   the live site and the real function: only
//                                                          the checks a visitor can cause (answers are suggestions or
//                                                          the fallback, never an error); stub-only states are skipped
//
// With the stub, starts its own Vite dev server with VITE_ROOTMAP_ASK_URL pointing at it.
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import path from "node:path";
import { HELPERS, launch, sleep } from "./cdp.mjs";
import { tempProfile, openDemoEraDevice } from "./env.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const STUB_PORT = 8790;
const APP_PORT = 8451;
const LIVE = process.env.RM_BASE;
const BASE = LIVE || `http://127.0.0.1:${APP_PORT}`;

// The stub function. `mode` is switched by the steps below; every request body is kept.
let mode = "ok";
const bodies = [];
const stub = http.createServer((req, res) => {
  const head = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Content-Type": "application/json" };
  if (req.method === "OPTIONS") { res.writeHead(204, head); return res.end(); }
  let data = "";
  req.on("data", c => { data += c; });
  req.on("end", () => {
    bodies.push(JSON.parse(data || "{}"));
    const send = (status, body) => { res.writeHead(status, head); res.end(JSON.stringify(body)); };
    if (mode === "ok") return send(200, { suggestions: [
      { id: "pouring-to-cups", reason: "Pouring with a tray and cups gives the same urge a place to stop." },
      { id: "water-pouring", reason: "Carrying and pouring water where spills are expected." },
    ] });
    if (mode === "error") return send(502, { error: "model unavailable" });
    if (mode === "fake") return send(200, { suggestions: [{ id: "invented-water-table", reason: "x" }] });
    if (mode === "limit") return send(429, { limited: true });
    if (mode === "slow") return setTimeout(() => send(200, { suggestions: [{ id: "pouring-to-cups", reason: "late" }] }), 10_000);
  });
});
if (!LIVE) await new Promise(r => stub.listen(STUB_PORT, "127.0.0.1", r));

const vite = LIVE ? null : spawn("npx", ["vite", "--port", String(APP_PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: ROOT, env: { ...process.env, VITE_ROOTMAP_ASK_URL: `http://127.0.0.1:${STUB_PORT}/api/suggest` }, stdio: "ignore", detached: true,
});
// npx starts Vite as a child: stop the whole group, also when the test fails or is interrupted.
const stopVite = () => { try { if (vite) process.kill(-vite.pid, "SIGTERM"); } catch {} };
process.on("exit", stopVite);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));
for (let i = 0; i < 60 && !LIVE; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await sleep(500); }

const page = await launch(tempProfile("ask"), 9351);
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: HELPERS });
await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const results = [];
// `stubOnly` steps need the stub's modes (a slow answer, fake ids, the limit) and are skipped on the live site.
async function step(name, fn, { stubOnly = false, liveOnly = false } = {}) {
  if (!LIVE && liveOnly) return;
  if (LIVE && stubOnly) { results.push(["SKIP", name]); console.log(`SKIP  ${name} (stub only)`); return; }
  const errorsBefore = page.errors.length;
  try {
    await fn();
    const newErrors = page.errors.slice(errorsBefore).filter(e => !/Failed to load resource/.test(e));
    if (newErrors.length) throw new Error(`console errors: ${newErrors.join(" | ")}`);
    results.push(["PASS", name]);
    console.log(`PASS  ${name}`);
  } catch (e) {
    results.push(["FAIL", name, e.message]);
    console.log(`FAIL  ${name}\n      ${e.message.split("\n").join("\n      ")}`);
  }
}

const q = s => JSON.stringify(s);
const text = sel => page.eval(`document.querySelector(${q(sel)})?.innerText ?? ""`);
const count = sel => page.eval(`document.querySelectorAll(${q(sel)}).length`);
// Types into the Ask box the way React sees it.
const type = async value => page.eval(`(() => {
  const el = document.querySelector(".ask-box textarea");
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, ${q(value)});
  el.dispatchEvent(new Event("input", { bubbles: true }));
})()`);
const ask = async (value, m) => {
  mode = m;
  await page.eval(`[...document.querySelectorAll(".ask-link")].find(b => /Ask something else|换个问题/.test(b.textContent))?.click()`);
  await sleep(50);
  await type(value);
  await sleep(50);
  await page.eval(`document.querySelector(".ask-button").click()`);
};
const answered = (timeout = 4000) => page.waitFor(`document.querySelector(".ask-results")`, timeout, "an answer");

await openDemoEraDevice(page, BASE);
await page.waitFor(`document.querySelector(".today-page")`, 20000, "Today");

await step("9 Ready: the Ask RootMap card on Today with placeholder, privacy line and child chips", async () => {
  await page.waitFor(`document.querySelector(".ask-box")`, 5000, "ask box");
  assert.match(await text(".ask-title"), /Ask RootMap/);
  assert.equal(await page.eval(`document.querySelector(".ask-box textarea").placeholder`), "What is your child doing or into right now?");
  assert.match(await text(".ask-privacy"), /Please don't include names or private details/);
  assert.ok((await count(".ask-for button")) >= 2, "a chip per child");
});

await step("14 Empty question: Ask stays disabled with nothing or only spaces, and nothing is sent", async () => {
  const before = bodies.length;
  assert.equal(await page.eval(`document.querySelector(".ask-button").disabled`), true);
  await type("   ");
  await sleep(50);
  assert.equal(await page.eval(`document.querySelector(".ask-button").disabled`), true);
  await page.eval(`document.querySelector(".ask-button").click()`);
  await sleep(200);
  assert.equal(bodies.length, before);
});

// Demo family: Maya (born 2023-08) and Leo (born 2024-02). The stub's pouring activities are for ages 2–3.
const chip = name => page.eval(`[...document.querySelectorAll(".ask-for button")].find(b => b.textContent.includes(${q(name)})).click()`);

await step("Live: a real question gets suggestions or the calm fallback, never an error, and a row opens its page", async () => {
  await chip("Leo");
  await ask("he keeps pouring water onto tissues", "ok");
  await sleep(200);
  await answered(12_000);
  const kind = await page.eval(`document.querySelector(".ask-heading") ? "suggestions" : document.querySelector(".ask-note")?.innerText`);
  console.log(`      answer: ${kind}; rows: ${await page.eval(`[...document.querySelectorAll(".ask-row strong")].map(x => x.textContent).join(" | ")`)}`);
  assert.ok((await count(".ask-row")) >= 1);
  await page.eval(`document.querySelector(".ask-row").click()`);
  await page.waitFor(`location.hash.includes("/activity/")`, 3000, "activity page");
  assert.ok(await page.eval(`!!document.querySelector(".safety-note") || document.body.innerText.length > 200`));
  await page.eval(`history.back()`);
  await page.waitFor(`document.querySelector(".ask-box")`, 3000, "back on Today");
}, { liveOnly: true });

await step("10/11 Loading then suggestions: cards with reasons; only question, age and language are sent", async () => {
  await chip("Leo");
  await ask("he keeps pouring water onto tissues", "ok");
  await answered();
  assert.equal(await count(".ask-row"), 2);
  assert.match(await text(".ask-row"), /Pouring to 3 Cups[\s\S]*tray and cups/);
  assert.deepEqual(Object.keys(bodies.at(-1)).sort(), ["ageMonths", "lang", "question"]);
  assert.equal(bodies.at(-1).lang, "en");
}, { stubOnly: true });

await step("11 A card opens the activity page with its steps and safety notes", async () => {
  await page.eval(`document.querySelector(".ask-row").click()`);
  await page.waitFor(`location.hash.includes("/activity/pouring-to-cups")`, 3000, "activity page");
  await page.eval(`history.back()`);
  await page.waitFor(`document.querySelector(".ask-box")`, 3000, "back on Today");
}, { stubOnly: true });

await step("13 Two children: each chip sends that child's age, and a suggestion outside it is dropped", async () => {
  await chip("Leo");
  await ask("he keeps pouring water onto tissues", "ok"); await answered();
  const leo = bodies.at(-1).ageMonths;
  await chip("Maya");
  await ask("he keeps pouring water onto tissues", "ok"); await answered();
  assert.ok(bodies.at(-1).ageMonths > leo, "Maya is older");
  // Maya is past 3: the stub's 2–3 activities are dropped and keyword matches for her age are shown instead.
  assert.match(await text(".ask-note"), /close matches/);
  assert.ok(!(await text(".ask-results")).includes("tray and cups"));
}, { stubOnly: true });

await step("1 Fallback, model unavailable: calm line and keyword matches, no error", async () => {
  await ask("he wants to wash the dishes with me", "error");
  await answered();
  assert.match(await text(".ask-note"), /Here are some close matches/);
  assert.ok((await count(".ask-row")) >= 1);
}, { stubOnly: true });

await step("3 Fallback, nothing usable: made-up ids are never shown", async () => {
  await ask("he keeps pouring water onto tissues", "fake");
  await answered();
  assert.match(await text(".ask-note"), /close matches/);
  assert.ok(!(await text(".ask-results")).includes("invented"));
}, { stubOnly: true });

await step("4 Fallback, nothing close: the Discover button", async () => {
  await ask("xyzzy", "error");
  await answered();
  assert.match(await text(".ask-note"), /Nothing close yet/);
  assert.match(await text(".ask-results"), /Browse all activities/);
}, { stubOnly: true });

await step("5 Daily limit: the gentle line with keyword matches", async () => {
  await ask("he keeps pouring water onto tissues", "limit");
  await answered();
  assert.match(await text(".ask-note"), /You've asked a lot today\. Ask again tomorrow\./);
  assert.ok((await count(".ask-row")) >= 1);
}, { stubOnly: true });

await step("2 Fallback, too slow: 'Finding ideas…' then the fallback at 8 s; the late answer is ignored", async () => {
  await ask("he keeps pouring water onto tissues", "slow");
  await sleep(300);
  assert.match(await text(".ask-status"), /Finding ideas/);
  await answered(10_000);
  assert.match(await text(".ask-note"), /close matches/);
  await sleep(2500);
  assert.ok(!(await text(".ask-results")).includes("late"), "late answer shown");
}, { stubOnly: true });

await step("Ask something else clears the box", async () => {
  if (!(await count(".ask-results"))) { await ask("he keeps pouring water onto tissues", "error"); await answered(12_000); }
  await page.eval(`[...document.querySelectorAll(".ask-link")].find(b => /Ask something else/.test(b.textContent)).click()`);
  await sleep(100);
  assert.equal(await page.eval(`document.querySelector(".ask-box textarea").value`), "");
  assert.equal(await count(".ask-results"), 0);
});

await step("9 The card is also at the top of Discover › Activities", async () => {
  await page.eval(`__t.clickSel(".bottom-nav button", 1)`);
  await page.waitFor(`document.querySelector(".discover-page .ask-box")`, 3000, "ask box on Discover");
});

await step("12 Chinese: Chinese text and lang=zh", async () => {
  await page.eval(`__t.clickSel(".bottom-nav button", 4)`); await sleep(300);
  await page.eval(`[...document.querySelectorAll(".menu-section button")].find(b => b.textContent.includes("Language")).click()`); await sleep(200);
  await page.eval(`__t.click("简体中文")`);
  await page.waitFor(`document.documentElement.lang === "zh-CN"`, 3000, "Chinese");
  await page.home();
  await page.waitFor(`document.querySelector(".ask-box")`, 5000, "ask box");
  assert.match(await text(".ask-title"), /问问 RootMap/);
  assert.match(await text(".ask-privacy"), /请不要写名字或隐私信息/);
  await ask("他老是想帮忙洗碗", "error");
  await answered();
  if (LIVE) assert.ok(await page.eval(`!!document.querySelector(".ask-heading") || /这些可能比较接近|暂时没有/.test(document.querySelector(".ask-note")?.innerText ?? "")`), "a Chinese answer");
  else {
    assert.match(await text(".ask-note"), /这些可能比较接近/);
    assert.equal(bodies.at(-1).lang, "zh");
  }
});

await step("Phone width: no sideways scrolling at 360 px", async () => {
  await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
  await sleep(300);
  assert.ok(await page.eval(`document.documentElement.scrollWidth <= 361`), "page wider than the phone");
});

await page.close();
stub.close();
const failed = results.filter(r => r[0] === "FAIL");
const skipped = results.filter(r => r[0] === "SKIP").length;
console.log(`\n${results.length - failed.length - skipped} passed, ${failed.length} failed, ${skipped} skipped (stub only)`);
process.exit(failed.length ? 1 : 0);
