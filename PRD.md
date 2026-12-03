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
6. As a parent, I can tap one of my recent questions to ask it again.

## Features and acceptance criteria

| # | Feature | Done when |
|---|---|---|
| F1 | Ask box on Today and Discover | The box shows on Today and at the top of Discover › Activities, in the parent's language, only when the build has cloud on and the parent is signed in. Guests see nothing new. The Ask button stays disabled until the box has text other than spaces, so an empty question is never sent. |
| F2 | Grounded suggestions | Up to 3 cards, each opening the existing activity page (`#/activity/<id>`). Every id exists in `catalogItems()` and `suitsAge()` holds for the chosen child. Each card has a reason of 140 characters or fewer in the interface language. |
| F3 | Server-side model call | The Claude API is called only by the `suggest-activities` Edge Function. No model key appears in the browser bundle (checked by the existing secret-key guard and a test). |
| F4 | Safety net and fallback | Invalid or unsuitable ids are dropped. If no valid suggestion is left, or the call fails or takes more than 8 s, the app shows `searchCatalog()` results with "Here are some close matches." When the whole question finds nothing, each word is searched on its own; if that also finds nothing, a calm line says so and links to Discover. An answer that arrives after 8 s is ignored. |
| F5 | Daily limit | No more than 20 requests per account per day, enforced on the server. Past the limit, the parent sees a gentle message and the keyword fallback. |
| F6 | Recent questions | The last 5 questions are kept on this device only (setting `rootmap-ask-recent`), are never synced or exported in a backup, and can be cleared. |

## What gets sent to the model

Only: the question text (trimmed, at most 300 characters), the child's age in months, the interface language, and the compact catalog. No name, no family id, no records. Under the box: "Please don't include names or private details." / "请不要写名字或隐私信息。"

## Success measures

- In a test set of 20 questions (10 EN, 10 ZH): 0 invalid ids shown, and at least 16 of 20 answers judged "useful" by me and one other parent.
- Median time from Ask to cards is 5 s or less on a normal connection.
- Usage analytics feature `ask.suggestions`: impressions (box shown) and clicks (a suggestion opened). It follows RootMap's existing rule: feature key only, never the question text.

## Release

Behind a build flag `VITE_ROOTMAP_ASK=on` (off by default), tested on the staging build first, the same way shared profiles were rolled out.

## Open questions

See "What I do not know yet" in [PROPOSAL.md](PROPOSAL.md): whether ids stay valid, speed from mainland China, and how strongly to warn about private details.
