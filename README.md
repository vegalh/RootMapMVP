<p align="center">
  <img src="docs/logo.svg" alt="RootMap logo" width="88" height="88">
</p>

<h1 align="center">RootMap</h1>

<p align="center">
  A calm, Montessori-inspired companion for parents of young children.<br>
  Find meaningful things to do together, keep the moments that matter, and see your child grow.
</p>

<p align="center">
  <a href="https://vegalh.github.io/rootmapmvp/"><strong>Try the web app</strong></a>
  &nbsp;·&nbsp; English &amp; 简体中文 &nbsp;·&nbsp; Web &amp; iOS
</p>

---

## Final project: Ask RootMap

**Live link:** https://vegalh.github.io/rootmapmvp/ (no sign-in needed; works on a phone and a laptop)

**Website:** https://myrootmap.com, RootMap's landing page with the articles I wrote for parents (it links to the app).

Everything RootMap had before the final project is earlier work (see [PROPOSAL.md](PROPOSAL.md), "Where this project starts"). The final project is **Ask RootMap**, planned in [PROPOSAL.md](PROPOSAL.md), [PRD.md](PRD.md) and [DESIGN.md](DESIGN.md), with project rules in [AGENTS.md](AGENTS.md).

### The person and the need

The people are two Chinese families I know who use RootMap at home: **郭京 (Guō Jīng)** and a parent from the **丁 (Dīng)** family. Their children are **火星 (Huǒxīng)**, a 2½-year-old boy who is the family's second child, and **晴好 (Qínghǎo)**, a girl the same age who is the family's first child.

**The need:** a parent sees an everyday urge, like a toddler pouring water onto tissues until the bathroom floor is soaked, and wants a Montessori activity that gives that urge a contained place to happen. But they don't know the Montessori words to search for. RootMap's search matched words, not situations: "pouring water everywhere" found nothing.

### What it does

The parent types, in English or Chinese, what their child is doing or into right now. RootMap answers with up to three activities **from its own catalog of 186 activities and songs**, each with one sentence on why it fits. Each one opens the full activity page with its five steps and its safety notes. The model only chooses; it never writes activity content, because AI tools get Montessori content wrong (see "The required question" below).

How it works: the page calls my own Vercel function ([ask-api/api/suggest.js](ask-api/api/suggest.js)), which checks a daily limit of 20 questions per visitor in Supabase, then calls a Claude model (`anthropic/claude-haiku-5.5`) through OpenRouter with instructions written for RootMap and these parents. The app checks every answer: only real catalog ids that suit the child's age are shown. If the model is down, slow (over 8 s), returns nothing usable, or the limit is reached, the parent gets keyword matches with a calm line, never an error.

### How to use it

1. Open the live link. Ask RootMap is the first card on **Today**, and at the top of **Discover › Activities**.
2. With more than one child, tap the child you're asking about.
3. Type what your child is doing, e.g. "he keeps pouring water onto tissues" or "他老是想帮忙洗碗", and tap **Ask**. Leave out names and private details.
4. Tap a suggestion to open its activity page. **Ask something else** clears the box.

To run it yourself: `npm install && npm run dev`, with `VITE_ROOTMAP_ASK_URL` set as in [.env.example](.env.example). Without it, the Ask box is hidden.

## Frameworks and libraries

Every version is pinned in [package.json](package.json).

| Library or service | Version | Its job in RootMap |
|---|---|---|
| React, React DOM | 19.3.0 | Builds every screen as components, including the Ask box ([src/components/AskBox.tsx](src/components/AskBox.tsx)). |
| Vite | 8.3.4 | Dev server and production build of the website. |
| @vitejs/plugin-react | 6.1.2 | Lets Vite compile React's JSX. |
| TypeScript | 5.9.3 | Type-checks the app (`npm run typecheck`). |
| Tailwind CSS, @tailwindcss/vite | 4.3.3 | Utility CSS and the global stylesheet, with RootMap's own design tokens in [src/index.css](src/index.css). |
| @fontsource/nunito, @fontsource/caveat | 5.3.0 | The body and heading fonts, bundled so they load in mainland China. |
| @supabase/supabase-js | 2.117.3 | Optional account sign-in and sync (the earlier work). |
| Supabase (Postgres) | — | Holds the daily limit table `suggestion_requests` (RLS on, no policies) and `take_suggestion_slot()` ([migration](supabase/migrations/20261202000100_suggestion_requests.sql)). Every table has Row Level Security. |
| Vercel Functions | Node 22 | Runs [ask-api/api/suggest.js](ask-api/api/suggest.js), the only place the model key exists (as a Vercel setting). It has no npm dependencies. |
| OpenRouter + Claude Haiku 5.5 | `anthropic/claude-haiku-5.5` | The model that chooses activities from the catalog. |
| @capacitor/core, @capacitor/ios, @capacitor/cli | 8.5.3 | Wraps the same build as an iOS app (not part of the final project). |
| @capacitor/local-notifications | 8.3.1 | The daily reminder in the iOS app. |
| supabase (CLI) | 2.120.0 | Local database for tests, and applying migrations. |
| pg, @types/pg | 8.23.1 | Database tests talk to the local Postgres directly. |
| oxfmt | 0.2.0 | Code formatting. |
| @types/node, @types/react, @types/react-dom | 22.20.5, 19.3.0, 19.3.0 | Type definitions for TypeScript. |

No API key is in the repo: the build refuses secret keys in any `VITE_` variable, and the model key lives only in the `rootmap-ask` Vercel project's settings.

## Tests

The states and what each should look like are in [PROPOSAL.md](PROPOSAL.md), "States to test". All tests below were run on **2026-12-11 at about 22:25 EST**, after the last change to the code (`c5366d9`, the sign-in/invitation fix). The live site serves the build of `c5366d9`.

| Suite | Where it ran | Result |
|---|---|---|
| Unit tests, `npm test` (incl. [tests/unit/ask.test.ts](tests/unit/ask.test.ts): validation, keyword fallback, timeouts, the limit, what is sent) | my laptop | 271 passed, 0 failed |
| `npm run typecheck` | my laptop | no errors |
| Daily limit, [tests/db/suggestions.test.ts](tests/db/suggestions.test.ts) | local Supabase, and GitHub Actions on `c5366d9` | all database suites passed in CI (run `48919360896`) |
| Browser test of every state with a stub function, `npm run test:e2e:ask` | my laptop, headless Chrome at 390 px | 14 passed, 0 failed |
| The same browser test **on the live link**, `RM_BASE=https://vegalh.github.io/rootmapmvp/ npm run test:e2e:ask` | live site + live Vercel function with the model | 7 passed, 0 failed, 8 skipped (states that need the stub's slow, broken or limited answers); the live question got model suggestions: *Washing Dishes*, *Washing Greens*, *Sponge and Water Tray* |
| Full browser suite, `npm run test:e2e:cloud` (10 files, incl. sign-in and invitation links) | my laptop, local Supabase | 119 passed, 0 failed |
| Full browser suite with the cloud off, `npm run test:e2e` (15 suites) | my laptop | all passed |

**State by state, on the live link** (phone size in headless Chrome, 2026-12-02; states 1 and 11 rechecked 2026-12-06 and again 2026-12-11, plus screenshots I looked at):

| # | State | Result |
|---|---|---|
| 1 | Keyword fallback, model unavailable | Pass (2026-12-02, before the key was set): "Here are some close matches." with 3 activities, no error. Now that the model answers, checked with the stub. |
| 2 | Too slow (8 s) | Checked with the stub only (the live function can't be made slow on purpose). |
| 3 | Nothing usable (made-up ids) | Checked with the stub only. |
| 4 | A full sentence / nothing close | Pass: "he wants to wash the dishes with me" finds *Washing Dishes*; "xyzzy" shows "Nothing close yet." and the Discover button. |
| 5–7 | Daily limit, per visitor, resets | The limit's database test passes locally and in CI; the app's limit message was checked with the stub. Not done live (it needs 21 real model calls). |
| 8 | Hidden | Pass: `npm run dev` without `VITE_ROOTMAP_ASK_URL` shows no Ask box. |
| 9 | Ready | Pass: the card on Today and on Discover, with chips for both demo children and the privacy line. |
| 10 | Loading | Pass: "Finding ideas…". |
| 11 | Suggestions from the model | Pass (2026-12-06, and again 2026-12-11 after the Vercel fix below): "he wants to wash the dishes with me" → *Washing Dishes*, *Washing Greens*, *Sponge and Water Tray*, each with a one-sentence reason; "my toddler keeps pouring water onto tissues" → *Pouring to 3 Cups*, *Pouring Stars*, *Getting Water*; "他总想帮我洗碗" → Chinese reasons with *Washing Dishes* first. |
| 12 | Chinese | Pass: Chinese card, placeholder, privacy line and fallback line. |
| 13 | Two children | Checked with the stub (each chip sends its child's age; a suggestion outside it is dropped). |
| 14 | Empty question | Pass: Ask stays disabled; nothing is sent. |

**A test that failed, and its fix:** the first live run failed. Vercel answered the browser's CORS preflight with a 404, so the live site could never reach the function and always fell back to keywords. The stub tests couldn't catch this. Fixed in [`2574fe5`](https://github.com/vegalh/RootMapMVP/commit/2574fe5) and confirmed by the second live run.

**A second failure, and its fix (2026-12-06):** once the key was set, the live function still answered "model unavailable". The Vercel logs showed the model's JSON was cut off: hidden reasoning used up the 400-token limit before the answer was finished (3 of 6 tries in a local rerun). Fixed in `44d61d9` by turning reasoning off and allowing 1000 tokens; then 8 of 8 tries were complete, about 1.5 s each.

**A third failure, and its fix (2026-12-11):** re-running the live test after an unrelated push found the live function answering every request with a 404, which the browser reported as a CORS error. Two Vercel project settings, not app code, were at fault: (1) "Vercel Authentication" (Deployment Protection) had become enabled for Production, returning a 401 for every public request; (2) the project's GitHub auto-deploy had no Root Directory set, so a routine push to `main` built from the repo root instead of `ask-api/`, silently replacing the working production deployment with one missing the function entirely. Fixed by scoping Deployment Protection to preview deployments only, setting the project's Root Directory to `ask-api`, and redeploying to production; confirmed by the live `test:e2e:ask` run above (7 passed, 0 failed) and the real suggestions in state 11. No app code changed; this was Vercel project configuration only.

**Known weak spot:** without the model, word-by-word matching can pick a loosely related song (for a 3-year-old, "pouring water onto tissues" also matches *Au Clair de la Lune*). The model path is what fixes this.

## User test

**Who:** 郭京 and a parent from the 丁 family, with their children 火星 (a 2½-year-old boy, a second child) and 晴好 (a girl the same age, a first child). I gave RootMap to both families to use with their children, and asked them what they tried and where they got stuck.

**What they tried:** finding activities to do at home with their child in Discover, then doing them with the child by following an activity's steps.

**Where they got stuck:**
1. **Too few activities.** With 33 activities, they said there wasn't enough, and that many weren't things you can do in a family home.
2. **The child didn't follow.** They told me their child didn't do what they said. They had missed that every activity has five steps meant to be shown slowly, with time for the child to try and repeat.

**What I changed:**
1. I grew the catalog from 33 to 80 activities chosen for home ([`28dce12`](https://github.com/vegalh/RootMapMVP/commit/28dce12) → [`2398427`](https://github.com/vegalh/RootMapMVP/commit/2398427), 17–20 October), then added 51 activities for babies and 55 music activities and songs, 186 in all. When they tried it again, they liked it.
2. I made the five steps clearer, and added safety warnings to the activity pages.

**What it led to:** the families' questions showed me that parents need help with *how* to do an activity, not only *which* one. That led to a landing page with articles I wrote ([myrootmap.com](https://myrootmap.com)), and to plans for onboarding and parenting tips. It's also why every Ask RootMap answer opens the full activity page, with its steps and safety notes, instead of the model writing its own instructions. None of the testers noticed that the children's photos in the app are AI-generated.

This test covered the catalog, not Ask RootMap itself. A test of Ask RootMap with one of these families is on the Later list in [PRD.md](PRD.md).

## The required question

> Pick one piece of AI output you did not accept as-is. What did it give you, what did you change, and how did you know it needed changing?

**Commit [`58f5981`](https://github.com/vegalh/RootMapMVP/commit/58f5981)** ("Ask RootMap: test with real situations, not climbing the bookshelf").

- **What the agent gave me:** test cases for the keyword fallback built around "climbing the bookshelf" and "爬书架". It tuned the search until those sentences returned climbing activities and songs, and wrote that into the unit tests and into the states in PROPOSAL.md.
- **What I changed:** I rejected it. Climbing a bookshelf isn't a Montessori activity, and it isn't something RootMap should encourage, so a test that rewards finding "climbing" activities for it tests the wrong thing. The tests, the states and the model's instructions now use situations the test families actually described: pouring water onto tissues, wanting to wash the dishes, wanting to help cook. Each one expects a real practical-life activity from the catalog (*Pouring to 3 Cups*, *Washing Dishes*, *Scrubbing Potatoes*). I also added a rule to [AGENTS.md](AGENTS.md) so future test questions stay that way.
- **How I knew:** from knowing Montessori and the families. The agent was matching words. It didn't ask whether the behaviour was one to give a place to, or one to redirect.

It's the same problem I've had with AI and Montessori content all along. An agent once wrote a water-pouring activity for a photo of paper stars, and I corrected it in [`40e4191`](https://github.com/vegalh/RootMapMVP/commit/40e4191). That's why AGENTS.md now forbids agents from writing activity content I haven't supplied, and why Ask RootMap's model may only choose from the catalog.

## What I learned

- **AI gets Montessori wrong, confidently.** There's a lot of false Montessori material online, and models fill gaps with plausible inventions. The safe design was to let the model *choose* from content I checked, never write it, and to have the app check every id it returns.
- **Testing with real parents changed the product more than any feature did.** 33 activities felt empty; 100+ felt worth opening. And a parent saying "my child doesn't listen" was really asking how to present an activity. That pushed me toward the steps, the safety notes, and the articles.
- **Test on the live link, not only locally.** Every local test passed, and the live site still couldn't reach the model because of a CORS preflight. Only running the same test against the live link found it.
- **Plan the failure states first.** Writing the states in PROPOSAL.md before the code showed that the keyword fallback returned an empty list for real sentences. Fixing that (word-by-word matching, English and Chinese) made the app useful even when the model is down or blocked, which matters for parents in mainland China.
- **AI images were fine for this audience.** I replaced the children's photos with AI-generated ones, and none of the testers noticed or asked.

---

## About

RootMap is for parents and caregivers of toddlers and preschoolers (roughly ages 1 to 5), especially families drawn to Montessori ideas of independence, repetition and careful observation.

Each day it suggests one hands-on activity suited to each child's age, with clear steps and a materials list drawn from everyday home life. When something happens worth remembering, a parent can save it as a short moment with a photo. Over the weeks, those moments and activities build into a simple record of how each child is growing.

## Screenshots

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/today.jpg" alt="Today screen with today's inspiration for Maya" width="240"><br><sub><b>Today</b>: one idea per child</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/discover.jpg" alt="Discover screen with the activity library" width="240"><br><sub><b>Discover</b>: activities, books and collections</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/activity-detail.jpg" alt="Getting Water activity details" width="240"><br><sub><b>Activity</b>: skills, materials and steps</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/moments.jpg" alt="My Moments timeline" width="240"><br><sub><b>Moments</b>: photos and notes, by month</sub></td>
    <td align="center"><img src="docs/screenshots/my-week.jpg" alt="My Week plan" width="240"><br><sub><b>My Week</b>: a gentle weekly plan</sub></td>
    <td align="center"><img src="docs/screenshots/child-profile.jpg" alt="Child profile with journal" width="240"><br><sub><b>Child profile</b>: journal and activities</sub></td>
  </tr>
</table>

<sub>Screenshots are from the current app at iPhone size (390 × 844 pt) and show a demo family.</sub>

## Features

- **Today.** A daily activity idea for each child, a look back at a moment from earlier weeks, and a short reflection for parents.
- **Discover.** A library of Montessori-style activities (including interactive music activities) you can search and filter by setting, age, category and materials, plus curated picture books (English and Chinese editions) and themed collections.
- **Activity details.** The skills an activity builds, what you'll need, and step-by-step guidance. Save it, add it to your week, or mark it as tried.
- **Moments.** Photos and a few words, grouped by month, searchable, with a week-by-week recap.
- **Child profiles.** Each child has a journal and a history of the activities they've tried, so you can see their own path.
- **My Week.** Plan activities for the days ahead, keep saved ideas, and see what's been completed. Family goals and a family bookshelf are also available from Profile.
- **Bilingual, light and dark.** Full English and Simplified Chinese, plus light and dark appearance.
- **Private by default.** Everything is stored on the device, with no account needed. You can export and restore a backup at any time.
- **Account and sync (beta).** An optional account that backs up and syncs a family's data across devices: created with an email code, then signed in with email and password. It's on in builds configured with a Supabase project (beta builds, and the website once its production project is set up).

## Technology

| Area | What RootMap uses |
|---|---|
| Frontend | React 19, TypeScript 5.7, Vite 8 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) plus global CSS design tokens |
| Local data | IndexedDB through a single data layer (`src/lib/data/`), with a one-time migration from older localStorage data |
| Cloud backend (beta) | Supabase: Postgres with row-level security, private photo storage, and an Edge Function that verifies uploaded photos. Schema lives in `supabase/migrations/`. |
| Authentication (beta) | Supabase Auth email one-time codes |
| iOS | Capacitor 8 wraps the same web build in a native iOS app, with native haptics and status bar handling |
| Hosting | GitHub Pages, deployed by GitHub Actions on every push to `main` |
| Testing | Node's built-in test runner for unit and database tests; browser tests drive headless Chrome over the DevTools Protocol; database tests run in CI against a local Supabase stack |

For how data is stored and synced, see [docs/data-architecture.md](docs/data-architecture.md) and [docs/data-architecture-phase2.md](docs/data-architecture-phase2.md).

## Getting started

**Requirements:** Node.js 24 (needed for the tests; the app itself builds on Node 22) and npm. For iOS you also need macOS with Xcode.

### Run the web app

```bash
npm install
npm run dev
```

Open http://localhost:8443. Without any `.env` file, the app runs fully local, with no account and no network calls.

### Build

```bash
npm run build      # production build in dist/
npm run preview    # serve that build locally
```

### Run the iOS app

The iOS project in `ios/` loads the same `dist/` build.

```bash
npm run build
npx cap sync ios   # copy the build into the iOS project
npx cap open ios   # open it in Xcode
```

In Xcode, choose a simulator or a connected iPhone and press **Run**. Run `npm run build` and `npx cap sync ios` again after any web change.

### Tests

```bash
npm test             # unit tests
npm run typecheck    # TypeScript
npm run test:e2e     # browser tests (needs Google Chrome)
```

Database tests (`npm run test:db`) need Docker and a local Supabase stack (`npm run db:start`). See [tests/README.md](tests/README.md) for every suite.

### Cloud features (optional)

To try sign-in and sync against a local or staging Supabase project, copy the relevant block of [.env.example](.env.example) into `.env.development.local` or `.env.staging.local`. Only publishable keys belong there; the build refuses secret keys.

## Project structure

```
src/
  pages/        one file per screen
  components/   shared UI
  data/         activities, books, music, songs and other built-in content
  lib/          data layer, sync, i18n, dates and other helpers
  assets/       images and audio (activity photos, book covers, music)
prompts/        the briefs used to add content (songs, 0–12 month activities)
docs/           architecture and Shared Child Profiles notes, README images
design/         the opening animation's original design
supabase/       database migrations and the verify-photo Edge Function
ios/            Capacitor iOS project
tests/          unit, browser and database tests
```

### Where to find things

| I want to… | Open |
|---|---|
| Add or edit an activity (2–6 years) | [src/data/activities.ts](src/data/activities.ts) |
| Add or edit a 0–12 month activity, or add its photo | [src/data/infantActivities.ts](src/data/infantActivities.ts), photos in `src/assets/activities/infant/` |
| Add a book or its covers | [src/data/books.ts](src/data/books.ts), covers in `src/assets/books/` |
| Add a music activity or connect a recording | [src/data/music.ts](src/data/music.ts), audio in `src/assets/music/` |
| Change a song | [src/data/songs.json](src/data/songs.json) (only as supplied, see [prompts/](prompts/README.md)) |
| Add a collection (After Work, Nothing to Buy…) | [src/data/collections.ts](src/data/collections.ts) |
| Change "A Thought for Parents" | [src/data/thoughts.ts](src/data/thoughts.ts) |
| Change any English or Chinese wording | [src/lib/i18n.ts](src/lib/i18n.ts) |
| Change a screen | `src/pages/` (one file per screen, e.g. [TodayPage.tsx](src/pages/TodayPage.tsx)) |
| Change colours or fonts | [src/index.css](src/index.css), Chinese fonts in [src/rootmap-theme.css](src/rootmap-theme.css) |
| Read a content brief | [prompts/](prompts/README.md) |
| Understand how data is stored, synced or shared | [docs/](docs/README.md) |
| Change the database | a **new** file in `supabase/migrations/` (never edit an applied one) |

More detail for each of these is in [AGENTS.md](AGENTS.md).

## Status

RootMap is in active development. The web app and the local-only experience are complete and live; account sync is in beta, and the iOS app is in early setup. There is no open-source license yet.
