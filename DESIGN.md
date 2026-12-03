# DESIGN: Ask RootMap

How the features in [PRD.md](PRD.md) fit into the existing RootMap code. The existing project guide for agents is [AGENTS.md](AGENTS.md). Everything below is new unless it is marked "existing".

**Changed on 2026-12-02** (see PRD.md, Decisions): the model call moved from a Supabase Edge Function to a Vercel function calling OpenRouter; guests can ask; the daily limit is per visitor; recent questions moved to Later.

## Overview

```
Parent types a question (Today / Discover › Activities)
        │
        ▼
src/lib/ask.ts ──── VITE_ROOTMAP_ASK_URL set? ── no ──► box hidden
        │ yes
        ▼
POST <ask url>  { question, ageMonths, lang }        (8 s timeout; a later answer is ignored)
        │
        ▼
Vercel function: ask-api/api/suggest.js   (its own Vercel project; key only in Vercel settings)
  1. check origin (CORS) and input (question 1–300 chars, ageMonths 0–96 or null, lang en|zh)
  2. daily limit: Supabase RPC take_suggestion_slot(sha256(ip + salt)) → false = 429 { limited: true }
  3. call OpenRouter with the compact catalog + question (7 s timeout)
  4. keep only ids that exist in catalog.json, return { suggestions: [{ id, reason }] }
        │
        ▼
src/lib/ask.ts validates again: id in catalogItems(), suitsAge(), ≤ 3, reason ≤ 140 chars
        │ nothing valid / error / timeout / limit
        ├──────────────────────────────► keyword fallback (searchCatalog, then word by word)
        ▼
AskBox cards → #/activity/<id>  (existing ActivityDetailPage, with its steps and safety notes)
```

## New files

| File | What it does |
|---|---|
| `src/lib/ask.ts` | `askConfig`, `askRootMap(question, years, lang)`: builds the request, calls the function with a timeout inside try/catch, checks `response.ok`, validates the answer, falls back. Pure helpers (`validateSuggestions`, `keywordFallback`, `compactCatalog`) are exported for unit tests. |
| `src/components/AskBox.tsx` | The text box, the privacy line, the child chips, the loading line and the result cards. Used by `TodayPage.tsx` and `DiscoverPage.tsx`. |
| `ask-api/api/suggest.js` | The Vercel function: CORS, input checks, daily limit, model call, JSON answer. No dependencies (built-in `fetch` and `crypto`). |
| `ask-api/catalog.json` | The compact catalog, generated from `catalogItems()` so the server never drifts from the app. |
| `ask-api/package.json`, `ask-api/vercel.json` | Marks the folder as its own Vercel project (Node 22, ESM). |
| `scripts/build-ask-catalog.ts` | Writes `ask-api/catalog.json` (`npm run ask:catalog`). A unit test fails if the committed file is out of date. |
| `supabase/migrations/20261202000100_suggestion_requests.sql` | The request-count table and `take_suggestion_slot()` (a new migration; applied ones are never edited). |
| `tests/unit/ask.test.ts`, `tests/db/suggestions.test.ts` | Tests, listed below. |

## Changed files (small, additive)

- `src/pages/TodayPage.tsx`, `src/pages/DiscoverPage.tsx`: render `<AskBox />` when `askConfig.enabled`.
- `src/lib/i18n.ts`: new `ask*` strings in `copy.en` and `copy.zh`.
- `src/index.css`: `.ask-*` styles, built from the existing tokens (below).
- `.env.example`, `.github/workflows/deploy-pages.yml`: `VITE_ROOTMAP_ASK_URL`.

## Data

### Compact catalog (sent with every request)

`{ id, t, zh, cat, age, mins, d }` for each of the 186 items, where `d` is the English description cut to 100 characters. The description was added after the PROPOSAL measurement (titles alone don't say that *Pouring Stars* is paper, not water), which brings it to roughly 40 KB, about 11k tokens. It is the first, fixed part of the system message, so it can be cached between requests.

### Table `public.suggestion_requests`

| column | type | notes |
|---|---|---|
| `id` | `bigint` identity | |
| `visitor` | `text` | 64-char hex: SHA-256 of the network address and a secret salt (Vercel setting `LIMIT_SALT`). The address itself is never stored. |
| `created_at` | `timestamptz` | default `now()` |

No question text, no child, no answer is stored. RLS is on with no policies, so nobody can select, insert, update or delete rows through the API. The only way in is `public.take_suggestion_slot(p_visitor text)`, a `security definer` function that removes rows older than 2 days, returns false once the visitor has 20 rows since midnight UTC, and otherwise inserts a row and returns true. Execute is granted to `anon` so the Vercel function needs only the project's publishable key. Someone calling it directly can only use up slots for a hash they can't compute without the salt.

## The model call

- Through OpenRouter (`https://openrouter.ai/api/v1/chat/completions`), model from the Vercel setting `OPENROUTER_MODEL` (default `anthropic/claude-haiku-4.5`), `max_tokens` 400, `temperature` 0.3.
- System prompt: written for RootMap and for the parent in PROPOSAL.md (a parent of a toddler who sees an urge, like pouring water everywhere, and wants a contained way to meet it). It says: choose up to 3 ids from the catalog only; prefer activities that give the same urge a contained place; suit a child of {ageMonths} months; one warm sentence each in the parent's language, at most 140 characters; never invent an activity, materials or steps; never give medical, behavioural or developmental advice or judge the child; if nothing fits, return the closest one; JSON only.
- Keys are Vercel settings: `OPENROUTER_API_KEY` (my own key with a credit limit; the class key is used only on my machine), `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `LIMIT_SALT`, `ALLOWED_ORIGINS`. None is a `VITE_` variable, and none is in the repo.

## Validation in the app (never trust the answer)

`validateSuggestions(raw, years)`:
1. `suggestions` is an array (otherwise → fallback).
2. Keep items where `findActivity(id)` exists and, when the child's age is known, `suitsAge(activity, years)` holds.
3. Drop duplicates, keep the first 3, and cut a reason to 140 characters.
4. Zero left → fallback to `searchCatalog(question)` filtered by `suitsAge`, first 3, with "Here are some close matches." / "这些可能比较接近:".
5. If the whole question finds nothing, `searchCatalog` is run on each word on its own (English: split on anything that isn't a letter, words of 3+ letters, common words like "my" and "the" left out; Chinese, which has no spaces: every two-character piece). Results are ordered by how many words matched, then filtered and cut to 3 as above.
6. Still nothing → no cards, a calm line ("Nothing close yet. Browse all activities?" / "暂时没有接近的活动,去看看全部活动?") with a button to Discover › Activities.

The 8 s timeout wins: the request is aborted, and an answer that arrives after the fallback is shown is ignored, so the cards never change under the parent's thumb.

## Screens

- **Ask box:** a card at the top of Today (under the date) and of Discover › Activities (above the search). A heading "Ask RootMap" / "问问 RootMap", a text box with the placeholder "What is your child doing or into right now?" / "孩子最近在做什么、喜欢什么?", an Ask button (disabled until the trimmed text is non-empty, so an empty question is never sent), and the privacy line "Please don't include names or private details." / "请不要写名字或隐私信息。" under it. With 2+ children with a birthdate, child chips above the box (single select, the existing `.today-for` chip style).
- **Loading:** "Finding ideas…" / "正在找点子…" with a soft pulse from the existing `--dur-*` / `--ease-*` tokens; no pulse with reduced motion.
- **Results:** up to 3 rows: the activity's picture, title and the reason. Tapping a row opens the activity. "Ask something else" / "换个问题" clears the box.
- **Fallback:** the same rows, under a calm line: "Here are some close matches." when the model is down, slow or unusable; "You've asked a lot today. Ask again tomorrow. Here are some close matches." when the limit is reached.
- **Errors:** never red. Every failure ends in the fallback.

### Styling

The card uses the existing tokens only (`src/index.css`, so dark mode follows): `--card` background, `--border` border, an 18px radius and `--shadow`, `--primary` with `--on-primary` for the Ask button, `--radius-control` for the text box, `--muted` for the privacy and status lines, `--apricot` behind the fallback line. Rows are a 56px square picture, the title and the reason. It fits a 360 px wide phone without horizontal scrolling.

## Privacy

- Sent: question text (trimmed, at most 300 characters), age in months, language. The function adds the catalog. Not sent: names, ids, Moments, photos, journal, family.
- Stored on the server: only a hashed visitor and a time, deleted after 2 days.

## Tests

| Suite | Covers |
|---|---|
| `tests/unit/ask.test.ts` | `validateSuggestions`: fake ids, wrong age, duplicates, long reasons, bad shapes. `keywordFallback`: real situations from the test families ("he keeps pouring water onto tissues", "他老是想帮忙洗碗", "she wants to help me cook" …) find the matching practical-life activity word by word; nonsense finds nothing. `askRootMap` with a stubbed fetch: suggestions, a 500 (fallback), a 429 (limit), a timeout, a thrown network error. `ask-api/catalog.json` matches `compactCatalog()`. |
| `tests/db/suggestions.test.ts` | The 21st call in a day returns false; another visitor is unaffected; anon can't read or insert rows directly. |
| Live checks (by looking) | Every state in PROPOSAL.md, "States to test", on the live link, results and date in README.md ## Tests. |

## Build order

1. Docs (this file, PRD.md, PROPOSAL.md states, AGENTS.md rules).
2. Migration + db test.
3. `src/lib/ask.ts` + catalog script + unit tests.
4. Vercel function, deployed with its settings.
5. `AskBox` on Discover and Today; i18n; CSS.
6. `VITE_ROOTMAP_ASK_URL` on the website; every state checked on the live link.
