# PRD: Ask RootMap

Companion to [PROPOSAL.md](PROPOSAL.md). The technical plan is in [DESIGN.md](DESIGN.md).

## Problem

RootMap has 186 activities and songs, but a parent finds one only by browsing or by typing words that appear in it (`searchCatalog`). Parents describe what they see in everyday words: "my 2-year-old keeps pouring water everywhere", "她总是爬书架". Search matches words, not situations. Tested against the current `searchCatalog()`: "pouring" finds *Pouring to 3 Cups*, *Pouring Stars* and *Getting Water*, but the sentence a parent actually types, "pouring water everywhere", finds **nothing**. "climbing" finds *Cushion Mountain*, but "climbing the bookshelf" and "爬书架" find **nothing**.

## Users

- **Primary:** a parent of a child aged 0–5 who uses RootMap at home, in English or Chinese, usually on a phone, often with one hand and a child nearby.
- **Not for:** teachers, or parents who want a diagnosis or advice about behavior. Ask RootMap suggests things to do; it never assesses a child.

## Goals

1. A parent can go from "here is what my child is doing" to an activity page in under 15 seconds.
2. Every suggestion is a real RootMap activity that suits the child's age.
3. The parent can use it fully in Chinese as well as English.
4. It never makes RootMap feel less calm or less private.

## Non-goals

- A chat. There is one question and one answer, no back-and-forth.
- New activities written by the model. It only chooses from the catalog.
- Developmental advice, scores, or comparisons between children.
- Sending a child's name, photos, Moments or journal to the model.

## User stories

1. As a parent, I type what my child is into right now and see three activities that fit, so I can do one today.
2. As a parent, I see one short reason for each suggestion, so I know why it fits what I described.
3. As a parent with two children, I choose which child the question is about, so the ages fit.
4. As a parent who writes in Chinese, I get the reasons and titles in Chinese.
5. As a parent with a slow or blocked connection, I still get something useful (keyword matches) instead of a spinner that never ends.

## Features and acceptance criteria

| # | Feature | Done when |
|---|---|---|
| F1 | Ask box on Today and Discover | The box shows on Today and at the top of Discover › Activities, in the parent's language, whenever the build has an Ask address (`VITE_ROOTMAP_ASK_URL`), for guests and signed-in parents alike (changed, see Decisions). The Ask button stays disabled until the box has text other than spaces, so an empty question is never sent. |
| F2 | Grounded suggestions | Up to 3 cards, each opening the existing activity page (`#/activity/<id>`). Every id exists in `catalogItems()` and `suitsAge()` holds for the chosen child. Each card has a reason of 140 characters or fewer in the interface language. |
| F3 | Server-side model call | The model is called only by RootMap's own Vercel function (`ask-api/api/suggest.js`), through OpenRouter. The key lives only in that Vercel project's settings: no model key appears in the repo or the browser bundle (checked by the existing secret-key guard and a search of `dist/`). |
| F4 | Safety net and fallback | Invalid or unsuitable ids are dropped. If no valid suggestion is left, or the call fails or takes more than 8 s, the app shows `searchCatalog()` results with "Here are some close matches." When the whole question finds nothing, each word is searched on its own; if that also finds nothing, a calm line says so and links to Discover. An answer that arrives after 8 s is ignored. |
| F5 | Daily limit | No more than 20 requests per visitor per day (UTC), enforced on the server before the model is called. A visitor is a salted hash of the network address; nothing else is kept. Past the limit, the parent sees a gentle message and the keyword fallback. |
| ~~F6~~ | ~~Recent questions~~ | Moved to the Later list (see Decisions). |

## What gets sent to the model

Only: the question text (trimmed, at most 300 characters), the child's age in months, the interface language, and the compact catalog. No name, no family id, no records. Under the box: "Please don't include names or private details." / "请不要写名字或隐私信息。"

## Success measures

- In a test set of 20 questions (10 EN, 10 ZH): 0 invalid ids shown, and at least 16 of 20 answers judged "useful" by me and one other parent.
- Median time from Ask to cards is 5 s or less on a normal connection.
- Usage analytics feature `ask.suggestions`: impressions (box shown) and clicks (a suggestion opened). It follows RootMap's existing rule: feature key only, never the question text.

## Release

Off unless the build sets `VITE_ROOTMAP_ASK_URL` (the Vercel function's address). The website gets it from the GitHub repository variable of the same name. Tested locally with a stub, then on the live site.

## Open questions

See "What I do not know yet" in [PROPOSAL.md](PROPOSAL.md): whether ids stay valid, speed from mainland China, and how strongly to warn about private details.

## Decisions (including recommendations I changed)

| Date | Decision | Why |
|---|---|---|
| 2026-11-29 | **Kept:** answers come only from RootMap's catalog; the model never writes activity content. | AI tools hallucinate Montessori content (see AGENTS.md, "Montessori content"). Every suggestion has to land on a page whose steps and safety notes I checked. |
| 2026-12-02 | **Changed:** the model is called from a Vercel function through OpenRouter, not a Supabase Edge Function as DESIGN.md first said. | The course requires the model call to go through my own function on Vercel with the key only in Vercel's settings. The Edge Function plan was the agent's recommendation, made before I checked that rule. |
| 2026-12-02 | **Changed:** guests can ask too, not only signed-in parents. The limit is per visitor, not per account. | Most parents (and anyone opening the live link) use RootMap without an account. Hiding the feature behind sign-in meant the families I test with would never see it. |
| 2026-12-02 | **Changed:** the per-word keyword fallback, the "nothing close" line and the disabled empty Ask button were added. | Writing the states in PROPOSAL.md showed that "climbing the bookshelf" falls back to an empty list. |
| 2026-12-02 | **Cut to Later:** recent questions (F6) and the `ask.suggestions` analytics key. | Demo is 2026-12-03. Both need new storage rules (a device-only setting; a new `record_usage()` migration) and neither is needed to show the core feature. |

## Later

- Recent questions on this device (was F6): last 5, device-only, never synced or backed up, clearable.
- Analytics feature key `ask.suggestions` (impressions and suggestion clicks), with a new migration replacing `record_usage()`.
- Per-account limit for signed-in parents, so a family's limit follows them across networks.
- Math activities: the catalog has none, so "she loves counting" can only get a closest match.
- A user test of Ask RootMap itself with one of the test families (the user test so far covered the catalog; see README.md).
- Classroom Notes and the Printed Growth Book (rejected in PROPOSAL.md; kept here in case the need changes).
