// Ask RootMap's server (DESIGN.md "The model call"): POST { question, ageMonths, lang } → { suggestions: [{ id, reason }] }.
// A Vercel function in its own project (ask-api/). Every key is a Vercel setting, never in the repo:
//   OPENROUTER_API_KEY        the model key (my own, with a credit limit; never the class key)
//   OPENROUTER_MODEL          optional, default anthropic/claude-haiku-5.5
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY   for the daily limit (public values; the RPC is the only way in)
//   LIMIT_SALT                secret salt for the hashed visitor
//   ALLOWED_ORIGINS           comma-separated, default the website and the local dev server
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync(new URL("../catalog.json", import.meta.url), "utf8"));
const ids = new Set(catalog.map(a => a.id));
const MODEL_TIMEOUT_MS = 7000;
const LIMIT_TIMEOUT_MS = 2500;

// Written for RootMap and its parents (PROPOSAL.md: a parent whose toddler keeps pouring water onto tissues wants the
// same urge to have a contained place). It may only choose from the catalog: AI tools invent Montessori activities.
const SYSTEM = `You are Ask RootMap, inside RootMap, a calm Montessori-inspired app for parents of children aged 0-5, in English and Simplified Chinese.

A parent describes, in their own words, what their child is doing or into right now. Often it is an urge that makes a mess or worries them: pouring water onto tissues, pulling every tissue out of the box, wanting to wash the dishes or cook with the parent, opening and closing every lid. Your job is to choose up to 3 activities from the RootMap catalog below that give the same urge a safe, contained place to happen (for pouring water onto the floor: a pouring activity on a tray), or that the child would enjoy for the same reason. You never ban or scold the urge.

Rules:
- Choose ONLY ids that appear in the catalog. Never invent an activity, materials, steps or safety advice; the app shows each activity's own steps and safety notes.
- Prefer activities whose age range includes the child's age. Age is given in months; catalog ages are in years unless they say months.
- For each choice, write one warm, specific sentence (at most 140 characters) linking it to what the parent described, in the language given (en = English, zh = Simplified Chinese). Speak to the parent; don't use the child's name even if the parent wrote one.
- If nothing fits well, return the single closest activity anyway, with a reason that says honestly it is the closest RootMap has.
- Never give medical, behavioural, psychological or developmental advice, diagnoses or judgments about the child. If the parent asks for that, still only suggest activities.
- Answer with JSON only, no other text: {"suggestions":[{"id":"...","reason":"..."}]}

Catalog (JSON; t = English title, zh = Chinese title, cat = category, age = suitable age, mins = minutes, d = description):
${JSON.stringify(catalog)}`;

function cors(request) {
  const allowed = (process.env.ALLOWED_ORIGINS || "https://vegalh.github.io,http://localhost:8443,http://127.0.0.1:8443").split(",").map(s => s.trim());
  const origin = request.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (request, status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors(request), "Content-Type": "application/json", "Cache-Control": "no-store" } });


// true = this visitor may ask; false = today's 20 are used. Throws when the limit can't be checked (then we refuse:
// an unchecked limit could run up the bill).
async function takeSlot(request) {
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const visitor = createHash("sha256").update(`${process.env.LIMIT_SALT}:${ip}`).digest("hex");
  const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/take_suggestion_slot`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_PUBLISHABLE_KEY}` },
    body: JSON.stringify({ p_visitor: visitor }),
    signal: AbortSignal.timeout(LIMIT_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`limit check ${response.status}`);
  return (await response.json()) === true;
}

// The model's text → { id, reason }[] with only catalog ids. Tolerates a ```json fence around the object.
export function parseSuggestions(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return [];
  const list = JSON.parse(text.slice(start, end + 1)).suggestions;
  if (!Array.isArray(list)) return [];
  return list
    .filter(s => s && typeof s.id === "string" && ids.has(s.id))
    .map(s => ({ id: s.id, reason: typeof s.reason === "string" ? s.reason.slice(0, 200) : "" }))
    .slice(0, 3);
}

async function suggest(request) {
  let input;
  try { input = await request.json(); } catch { return json(request, 400, { error: "bad json" }); }
  const question = typeof input?.question === "string" ? input.question.replace(/\s+/g, " ").trim() : "";
  const ageMonths = input?.ageMonths === null || input?.ageMonths === undefined ? null : Number(input.ageMonths);
  const lang = input?.lang === "zh" ? "zh" : input?.lang === "en" ? "en" : null;
  if (!question || question.length > 300 || !lang || (ageMonths !== null && !(Number.isInteger(ageMonths) && ageMonths >= 0 && ageMonths <= 96))) {
    return json(request, 400, { error: "bad input" });
  }
  if (!process.env.OPENROUTER_API_KEY || !process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY || !process.env.LIMIT_SALT) {
    return json(request, 503, { error: "not configured" });
  }

  try {
    if (!(await takeSlot(request))) return json(request, 429, { limited: true });
  } catch (e) {
    console.error("limit", String(e));
    return json(request, 503, { error: "limit unavailable" });
  }

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "X-Title": "RootMap" },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || "anthropic/claude-haiku-5.5",
        // Reasoning off: with it on, hidden reasoning used up max_tokens and the JSON was cut off mid-answer
        // (found on the live function 2026-12-06: 3 of 6 replies truncated). Answers are ~200 tokens.
        max_tokens: 1000,
        reasoning: { enabled: false },
        temperature: 0.3,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Child's age: ${ageMonths === null ? "unknown" : `${ageMonths} months`}\nLanguage: ${lang}\nWhat the parent wrote: ${question}` },
        ],
      }),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error("model", response.status, (await response.text()).slice(0, 300));
      return json(request, 502, { error: "model unavailable" });
    }
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    return json(request, 200, { suggestions: typeof text === "string" ? parseSuggestions(text) : [] });
  } catch (e) {
    console.error("model", String(e));
    return json(request, 502, { error: "model unavailable" });
  }
}

// One handler for every method: Vercel answered the browser's CORS preflight (OPTIONS with
// Access-Control-Request-Method) with a 404 when the methods were separate exports, so the live site could never
// reach the model (found by the live run of tests/e2e/ask.mjs on 2026-12-02).
export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
    if (request.method !== "POST") return json(request, 405, { error: "POST only" });
    return suggest(request);
  },
};
