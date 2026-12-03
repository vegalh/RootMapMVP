# Final Project Proposal: Ask RootMap

## Where this project starts

My final project builds on **RootMap**, a bilingual (English / 简体中文) Montessori-style companion app for parents of children aged 0–5. I have been building RootMap since April 2026 (first commit `14f0496`, 2026-04-28). By the time of this proposal it already has a daily activity idea for each child, a catalog of 186 activities and songs, Moments (photos and notes), child journals, My Week planning, local-first storage with backup, and an optional Supabase account with sync and shared child profiles.

**All of that is earlier work, and I am not asking for it to be graded.** It is listed here only so the reader knows what the new work sits on top of. The final project is the new feature set described below. Every feature in it is one that RootMap does not have today (checked against the code at commit `5505e9e`). PRD.md and DESIGN.md describe it, and the code I add after this proposal is the part to be graded.

## Three ideas

| # | Idea (one sentence) | Who it is for | The need it meets | Where its data comes from |
|---|---|---|---|---|
| 1 | **Ask RootMap**: a parent describes, in their own words, what their child is doing right now, and gets back three activities from RootMap's catalog that fit, each with one line on why. | A parent of a toddler, e.g. a parent whose child keeps pouring water onto tissues and wiping the floor until the bathroom is soaked. | Turning a messy, everyday moment ("he won't stop climbing the bookshelf") into something useful to do, without already knowing the Montessori words to search for. | The parent's typed sentence, the child's age band, and RootMap's existing catalog of 186 activities and songs, ranked by a language model (Claude API) called from a server function. |
| 2 | **Classroom Notes**: a Montessori guide (teacher) sends a short weekly note about a child, and it appears in that child's journal at home. | A Montessori classroom guide with 20+ children. | Keeping parents informed without writing a long report for every child. | Typed by the guide, stored in a new table and shared with that child's family. |
| 3 | **Printed Growth Book**: once a month, turn a child's Moments into a printable PDF booklet for grandparents. | A grandparent who doesn't use a smartphone. | Seeing the grandchild's month on paper. | The family's own Moments and photos, already in RootMap. |

## Questions from my agent

> Prompt used: "Here are my three ideas for the final project: (1) Ask RootMap … (2) Classroom Notes … (3) Printed Growth Book …. Ask me one question at a time about who will use each one, what they need, and where its data comes from. Do not pick one for me and do not suggest new ideas."

| # | Idea | Question the agent asked | My answer |
|---|---|---|---|
| 1 | Ask RootMap | Think of one real parent who would use this. Tell me about the last time their child did something and they didn't know what to do with it. What was the child doing, and what did the parent end up doing? | The child was pouring water onto tissues and then wiping the floor, but it just kept getting wetter. The parent had to stop them and close the bathroom door. |
| 2 | Ask RootMap | When would the parent type a question into RootMap, and what words would they use? | They would want controllable water activities, or activities that don't make the mess. |
| 3 | Ask RootMap | Ask RootMap only picks from RootMap's own catalog. If nothing fits well (e.g. "a water activity with no mess at all"), what should happen? | Show the closest one. The parent will see the activity's safety notes. |
| 4 | Classroom Notes | Do you know a Montessori guide who would use this? How do they tell parents about a child's week today? | Yes. They use an app, Procare. |
| 5 | Classroom Notes | If the guide already sends updates through Procare, what's missing? What would make them switch or add something? | Planning. They will not switch, but would use something alongside Procare. |
| 6 | Printed Growth Book | Who is the grandparent, and how do they see photos of the grandchild today? | They usually see pictures on WeChat, or the parent shows them on the phone. |

**What the questions changed:**
- Idea 1's need is sharper than I first wrote. The parent doesn't only want to know "what is my child doing". They want an activity that gives the same urge (pouring, wiping) **a controlled place to happen, or one that doesn't make a mess**. A good answer for my example is a contained pouring activity (RootMap has *Pouring to 3 Cups* and *Pour Between Bowls*), not a ban on water.
- When nothing fits exactly, the closest match is still the right answer, because every RootMap activity page carries its own safety notes.
- My reason for rejecting idea 2 changed (see below).
- Idea 3's grandparent already sees photos, on WeChat or on the parent's phone, so paper isn't how they get them today.

## The idea I picked: 1, Ask RootMap

RootMap's catalog is large (186 items), but a parent can only find an activity by browsing or by searching for words that are in it. Parents don't think "practical life, pouring". They think "my child is dumping water everywhere." Ask RootMap connects the two. It answers only from activities RootMap already has, so every suggestion links to a full page with safety notes, materials and steps.

### Why I rejected the other two

- **2. Classroom Notes, rejected because of the person and the data.** I do know a guide who could use it, but they already send parents updates through Procare and won't switch. What they're missing is planning, not a way to send notes, so "send a weekly note" meets a need they don't have. Their classroom data would also stay in Procare, so RootMap would be a second place to type the same things. And the part of the idea that is about sending notes isn't new: RootMap's shared child profiles already let someone outside the family join a child's circle with "Add & Edit" access and write Moments.
- **3. Printed Growth Book, rejected because of the need.** I pictured a grandparent who doesn't use a smartphone, but the grandparents I asked about already see the grandchild's photos on WeChat or when the parent shows them on the phone. A printed book would meet a need they mostly don't have. Where photos do help, RootMap's Weekly Recap already makes a shareable picture of a week's Moments that a parent can send on WeChat. A monthly PDF would mostly repeat that feature.

## Features (all new; none exist in RootMap today)

1. **Ask box.** A text box ("What is your child doing or into right now?") on Today and at the top of Discover, in English and Chinese.
2. **Grounded suggestions.** Three activities from RootMap's own catalog that fit the child's age, each with a one-sentence reason in the parent's language, opening the existing activity page.
3. **Server-side model call.** A new Supabase Edge Function, `suggest-activities`, that holds the model key and calls the Claude API. The key never reaches the browser.
4. **Safety net.** Any activity id the model returns that isn't in the catalog, or doesn't suit the age, is dropped. When the model is unavailable, too slow, or returns nothing usable, the app falls back to its existing keyword search, with a quiet note.
5. **Daily limit.** A new table, `suggestion_requests`, counts requests per account per day so one account can't run up the bill.
6. **Recent questions on this device.** The last few questions a parent asked stay on this device only (a new local setting, never synced), so they can ask again with one tap.

## States to test

Each state the Ask box can be in, how to reach it, and what should appear. The limits and wording come from PRD.md (F1–F6) and DESIGN.md. The keyword fallback and the daily limit come first because they're the states a parent is most likely to hit without anything being broken: a slow connection from mainland China, or a busy day of asking.

| # | State | What you do | What you should see |
|---|---|---|---|
| 1 | **Keyword fallback: model unavailable** | Signed in, ask "pouring water everywhere" while the `suggest-activities` function is stopped (or stubbed to return an error). | No red error and no endless spinner. The calm line "Here are some close matches." / "这些可能比较接近:" with up to 3 keyword matches that suit the child's age, each opening its activity page. |
| 2 | **Keyword fallback: too slow** | Stub the function to answer after 10 s, then ask. | "Finding ideas…" for 8 s, then the same fallback as state 1. A late answer that arrives after that is ignored, so the cards don't change under the parent's thumb. |
| 3 | **Keyword fallback: nothing usable** | Stub the function to return only made-up ids, or only activities outside the child's age. | Every invalid suggestion is dropped and the fallback from state 1 appears. No made-up or wrong-age activity is shown. |
| 4 | **Keyword fallback: a full sentence** | With the model unavailable, ask "climbing the bookshelf" or "爬书架" (today's `searchCatalog()` finds 0 for both). | Something better than an empty list: matches from searching each word on its own (e.g. *Cushion Mountain* for "climbing"). If even that finds nothing, a calm line saying so, with a link to browse Discover. |
| 5 | **Daily limit reached** | Make 20 requests in one day with the same account, then ask a 21st time (on the local stack: run the db test, or lower the limit). | A gentle line that today's ideas are used up and the box works again tomorrow, with the keyword fallback below it. No error, no count of requests, and no model call is made (the server refuses before calling it). |
| 6 | **Daily limit is per account** | After state 5, sign in with a second account and ask. | Account 2 gets normal suggestions. Account 1 is still at the limit on any device it signs in on. |
| 7 | **Daily limit resets** | Ask with account 1 the next day (after midnight UTC). | Normal suggestions again. |
| 8 | **Hidden** | Open Today and Discover as a guest, or with `VITE_ROOTMAP_ASK` off. | No Ask box and nothing new anywhere. |
| 9 | **Ready** | Signed in, flag on, open Today, then Discover › Activities. | The box with "What is your child doing or into right now?", an Ask button and "Please don't include names or private details." With 2+ children, one child chip to choose. |
| 10 | **Loading** | Ask a question on a normal connection. | "Finding ideas…", with no animation when the phone asks for reduced motion. |
| 11 | **Suggestions** | Ask "pouring water everywhere" for a child aged about 2. | Up to 3 cards (e.g. *Pouring to 3 Cups*, *Pour Between Bowls*), each with a reason of 140 characters or fewer. Tapping a card opens `#/activity/<id>` with its safety notes. "Ask something else" clears the box. |
| 12 | **Chinese** | Switch the interface to 中文 and ask "她总是爬书架". | Chinese titles, Chinese reasons and Chinese fallback lines. |
| 13 | **Two children** | With a 1-year-old and a 4-year-old, ask the same question for each. | Different cards, each suiting the chosen child's age. |
| 14 | **Recent questions** | Ask three questions, reload, open the box. | The three questions, newest first (at most 5). Tapping one asks it again. Clear removes them. They're not on another device or in a backup file. |
| 15 | **Empty question** | Tap Ask with nothing typed, or only spaces. | Nothing is sent. The Ask button stays disabled until there's text. |

## What I do not know yet

I tried the part I'm least sure of, which is what the model would actually be given, before writing the PRD.

**What I tried:** I ran a script against the real catalog (`catalogItems()` in `src/lib/catalog.ts`, via the project's test loader) and built the compact list the model would see: id, English and Chinese title, category, age, minutes, setting and materials type.

**What I found:**

- **Size:** 186 items (131 activities and 55 music activities/songs). The compact JSON is about **24,350 characters, roughly 7,000 tokens**. That's small enough to send the whole catalog with every request, with no search index or embeddings. It's also big enough that the per-request cost matters, which is why there's a daily limit (feature 5). Sending the catalog first in every request should also let it be cached by the API.
- **Language:** every catalog item has a Chinese title (0 missing), so the model can answer in Chinese without inventing names.
- **Category balance:** the catalog is uneven: Practical Life 56, Music 55, Sensory & Movement 42, Language 15, Art & Creativity 12, Nature & Culture 6, **Math 0**. A question like "she loves counting" has no direct match today. The design has to allow an honest "closest we have" answer, and the model must not make up a math activity.
- **Today's search really does miss these questions:** with the existing `searchCatalog()`, "pouring" finds three pouring activities, but "pouring water everywhere", "climbing the bookshelf" and "爬书架" each return **0 results**. That confirms the need, and it also means the keyword fallback (feature 4) will often come back empty for full sentences. It needs a better answer than an empty list (for example, searching each word separately).
- **Keys:** the build already refuses secret keys in any `VITE_` variable (`src/lib/cloud/environment.ts`, `isSecretKey`), so the model key can only live in an Edge Function secret. RootMap already has one Edge Function (`supabase/functions/verify-photo/`) that checks the caller's sign-in the same way, so I can follow that pattern.

**What I still don't know:**

- **Whether the model returns only real catalog ids, every time.** I haven't made a live call yet: no API key is set up on this machine. Next step: add the key as a local Edge Function secret and run 20 sample questions (10 English, 10 Chinese), counting invalid ids and age mismatches.
- **Speed and reachability from mainland China.** RootMap avoids Google Fonts because they're blocked or slow there. I don't know yet whether a call through Supabase to the model API finishes in under ~5 seconds for a parent in China. If it doesn't, the keyword fallback (feature 4) becomes the main path for those parents.
- **What parents will type.** Parents may type a child's name or private details into the box. The design sends no names or Moments of its own, but it can't stop a parent from typing one. I need to decide how strongly to warn them.
