// Ask RootMap (PRD.md, DESIGN.md): a parent describes what their child is doing, RootMap's Vercel function asks the
// model to choose up to 3 catalog activities, and this module checks every answer before it is shown. Whatever goes
// wrong (no network, a slow or broken answer, the daily limit), the parent gets the keyword fallback instead.
import { catalogItems, findActivity, searchCatalog, searchText, suitsAge, type CatalogItem } from "./catalog";
import type { Activity, Lang } from "../types";

const env = import.meta.env ?? {};

// On only when the build has the function's address (VITE_ROOTMAP_ASK_URL); otherwise the box is hidden.
export const askConfig = (() => {
  const url = String(env.VITE_ROOTMAP_ASK_URL ?? "").trim();
  return { enabled: /^https?:\/\//.test(url), url };
})();

export const ASK_TIMEOUT_MS = 8000;
export const MAX_QUESTION = 300;
export const MAX_REASON = 140;

export type Suggestion = { activity: Activity; reason: string };
// "suggestions": the model's choices. "fallback": keyword matches, because the model was unavailable or slow, gave
// nothing usable, or the visitor reached the daily limit. `items` can be empty (then "Nothing close yet").
export type AskResult =
  | { kind: "suggestions"; items: Suggestion[] }
  | { kind: "fallback"; why: "unavailable" | "limit"; items: Activity[] };

// The catalog the model chooses from, in the shape the Vercel function sends it (ask-api/catalog.json is generated
// from this by scripts/build-ask-catalog.ts, and a unit test keeps the two the same).
export function compactCatalog() {
  return catalogItems().map(a => ({
    id: a.id,
    t: a.title,
    zh: a.zh?.title ?? "",
    cat: a.category,
    age: a.age,
    mins: a.minutes,
    d: a.description.length > 100 ? `${a.description.slice(0, 99).trimEnd()}…` : a.description,
  }));
}

const fits = (a: Activity, years: number | undefined) => years === undefined || suitsAge(a, years);

// The model's answer, trusted for nothing: only real catalog ids that suit the child's age, no duplicates, at most 3,
// each reason a short single line.
export function validateSuggestions(raw: unknown, years: number | undefined): Suggestion[] {
  const list = (raw as { suggestions?: unknown } | null)?.suggestions;
  if (!Array.isArray(list)) return [];
  const out: Suggestion[] = [];
  for (const item of list) {
    const id = typeof item?.id === "string" ? item.id : "";
    const activity = findActivity(id);
    if (!activity || !fits(activity, years) || out.some(s => s.activity.id === id)) continue;
    const text = typeof item?.reason === "string" ? item.reason.replace(/\s+/g, " ").trim() : "";
    const reason = text.length > MAX_REASON ? `${text.slice(0, MAX_REASON - 1).trimEnd()}…` : text;
    out.push({ activity, reason });
    if (out.length === 3) break;
  }
  return out;
}

// Common English words that would match half the catalog on their own.
const STOP = new Set("the and but for with she her his him they them their our out all any are was were has have had keeps keep wont won't doesnt doesn't dont don't really very just always every everywhere into onto from this that what when then than there here can like likes loves love lot lots some more most much now right time day son daughter baby child kid kids toddler".split(" "));

// Common Chinese characters that would match most of the catalog on their own.
const STOP_ZH = new Set("她他它的了是在总一不我们你孩子很都也就要会把着和又老这那个有没吗呢吧啊");

// "climbing" → "climb", "tissues" → "tissue", "poured" → "pour": a plain stem, so a word also matches its other forms.
const stem = (w: string) => w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith("ed") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;

// The pieces of a question searched one by one: English words of 3+ letters that aren't common words (by their stem),
// and for each run of Chinese, which has no spaces, every two-character piece and each uncommon single character:
// "想洗碗" → 想洗, 洗碗, 想, 洗, 碗.
export function questionWords(question: string): string[] {
  const q = question.toLowerCase();
  const out = new Set<string>();
  for (const w of q.match(/[a-z]+/g) ?? []) if (w.length >= 3 && !STOP.has(w)) out.add(stem(w));
  for (const run of q.match(/[\u4e00-\u9fff]+/g) ?? []) {
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
    for (const c of run) if (!STOP_ZH.has(c)) out.add(c);
  }
  return [...out];
}

// Keyword matches for the question: the whole question first (today's search), then word by word. A rare word counts
// for more than a common one ("tissue" is in few activities, "water" in many), so the most specific matches come
// first. Only activities that suit the child's age, at most 3.
export function keywordFallback(question: string, years: number | undefined, items: CatalogItem[] = catalogItems()): Activity[] {
  const whole = searchCatalog(question, { within: items }).filter(a => fits(a, years));
  if (whole.length) return whole.slice(0, 3);
  const words = questionWords(question)
    .map(w => ({ w, df: items.filter(a => searchText(a).includes(w)).length }))
    .filter(x => x.df > 0)
    .map(x => ({ w: x.w, weight: Math.log((items.length + 1) / x.df) }));
  if (!words.length) return [];
  return items
    .filter(a => fits(a, years))
    .map((a, i) => ({ a, i, n: words.reduce((sum, { w, weight }) => sum + (searchText(a).includes(w) ? weight : 0), 0) }))
    .filter(x => x.n > 0)
    .sort((x, y) => y.n - x.n || x.i - y.i)
    .slice(0, 3)
    .map(x => x.a);
}

// Asks the Vercel function, at most `timeoutMs`. The fetch sits inside try/catch and `response.ok` is checked before
// the body is read; a 429 is the daily limit. Every failure becomes the keyword fallback.
export async function askRootMap(
  question: string,
  { years, lang, url = askConfig.url, timeoutMs = ASK_TIMEOUT_MS, fetchImpl = globalThis.fetch.bind(globalThis), signal }: {
    years: number | undefined; lang: Lang; url?: string; timeoutMs?: number; fetchImpl?: typeof fetch; signal?: AbortSignal;
  },
): Promise<AskResult> {
  const text = question.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION);
  const fallback = (why: "unavailable" | "limit"): AskResult => ({ kind: "fallback", why, items: keywordFallback(text, years) });
  if (!text) return fallback("unavailable");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  signal?.addEventListener("abort", () => controller.abort());
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: text, ageMonths: years === undefined ? null : Math.floor(years * 12), lang }),
      signal: controller.signal,
    });
    if (response.status === 429) return fallback("limit");
    if (!response.ok) return fallback("unavailable");
    const items = validateSuggestions(await response.json(), years);
    return items.length ? { kind: "suggestions", items } : fallback("unavailable");
  } catch {
    // Offline, blocked, aborted at the timeout, or a body that isn't JSON.
    return fallback("unavailable");
  } finally {
    clearTimeout(timer);
  }
}
