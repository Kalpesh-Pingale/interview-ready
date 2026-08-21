# Interview Ready

A free, non-commercial web app that helps QA professionals prepare for interviews.
Created by **Kalpesh Pingale**, Solution Architect.

Pick a skillset and difficulty, take a timed multiple-choice quiz, and get a scored
breakdown with explanations and a study guide. Phase 2 adds AI-evaluated mock interview
answers and scenario reasoning.

---

## Running it on your machine

You need [Node.js](https://nodejs.org) 20 or newer. Check with `node --version`.

```bash
npm install     # downloads the libraries (only needed once)
```

There are **two ways to run it**, and the difference matters:

| Command | Opens on | Quiz, results, history | Mock interview & scenarios |
| --- | --- | --- | --- |
| `npm start` | http://localhost:4200 | Yes | **No** |
| `npm run dev:full` | http://localhost:4000 | Yes | Yes |

`npm start` runs only the Angular app. The AI evaluators live in `api/` as serverless
functions, and `ng serve` does not execute those — so the mock interview will report that
the evaluator is not running, no matter what keys you have set.

`npm run dev:full` runs the Angular app **and** the `api/` functions together, using the
Vercel CLI. Use it whenever you want the evaluators.

> The port is pinned to 4000 in the `dev:full` script. If something else is already using
> it, Vercel moves to the next free port and prints the address it actually used — read the
> line that says `Ready! Available at ...`.

### First-time setup for `npm run dev:full`

```bash
npx vercel login    # once per machine, free account
npm run dev:full    # first run asks a few questions
```

On the first run it will ask to link the folder to a Vercel project:

- `Which project?` → **Create a new project**
- `Name?` → accept or type your own
- `Customize settings?` → **No** (settings already live in `vercel.json`; answering yes
  hits a CLI bug where every option is locked and the prompt crashes)

Press `Ctrl+C` to stop either server.

### Commands

| Command | What it does |
| --- | --- |
| `npm start` | App only, fast startup, live reload |
| `npm run dev:full` | App **and** the `/api` evaluators |
| `npm run build` | Produces the optimised files for deployment, in `dist/` |
| `npm test` | Runs the automated tests once |
| `npm run pool:index` | **Validates every question** and rebuilds the pool index. Run after editing questions. |

---

## Features

### Phase 1 — quizzes (no account, no server, no cost)

- **Seven skillsets** — Functional, Automation, Performance, Security, SDET, API Testing,
  and **GenAI & LLM Testing**
- **Three difficulties** — Beginner (0–2 yrs), Intermediate (2–5 yrs), Expert (5+ yrs)
- Up to **30 questions in 30 minutes**, auto-submits at 00:00
- Question navigator, flag-for-review, refresh-safe (an unfinished quiz is restored)
- Results: score, per-question explanations, weak sub-topics, study guide
- **Download as PDF** (browser print) and **Copy results** — both fully client-side
- History of past attempts, reviewable again later

### Phase 2 — AI evaluators

- **Mock interview** — answer an open-ended question in your own words; a QA hiring
  manager persona scores it, names what you missed, outlines a strong answer and asks a
  follow-up you can answer in turn.
- **Scenario practice** — 15 real situations with no single right answer; a QA lead persona
  assesses your reasoning, prioritisation and blind spots.

These need LLM API keys and only run when the serverless functions are running. Without
them the rest of the app is unaffected — the pages show a clear message rather than breaking.

### Optional accounts

Sign-in is **optional and off by default**. Everything works signed out, with progress in
`localStorage`. Signing in only syncs quiz history across devices. Until Supabase is
configured, the sign-in button is hidden entirely.

---

## The question pool

Questions live in `public/data/questions/`, one file per skillset, plus an `index.json`
holding the counts. The setup screen reads only the small index; a skillset's questions are
fetched when you select it, so nobody downloads the whole pool to take one quiz.

**Always run `npm run pool:index` after editing questions.** It validates every question and
refuses to write the index if anything is wrong, so it doubles as a lint step.

### Adding questions

Append to the `questions` array in the relevant `public/data/questions/<skillset>.json`:

```json
{
  "id": "func-int-06",
  "skillset": "functional",
  "difficulty": "intermediate",
  "sub_topic": "Decision table testing",
  "question": "The question text…",
  "options": { "A": "…", "B": "…", "C": "…", "D": "…" },
  "correct_answer": "B",
  "explanation": "Why B is right, and why the strongest wrong answer is wrong.",
  "status": "approved"
}
```

Rules the validator enforces:

- `id` must be **globally unique** — it is how "don't repeat questions for this user" works
- `skillset` must match the filename; `difficulty` must be `beginner`, `intermediate` or `expert`
- Exactly four non-empty options, and `correct_answer` must be A, B, C or D
- **`status` must be `"approved"` to be served.** `"pending_review"` questions are hidden from users

That last rule is the human-in-the-loop gate: the batch generator appends new questions as
`pending_review`, and they go live only once you have read them and flipped the flag.

Answer options are **shuffled on every attempt**, so the position of the correct answer in
the JSON is never visible to a user.

---

## Enabling the Phase 2 evaluators

The LLM calls happen in `api/evaluate-answer.ts` and `api/evaluate-scenario.ts`, which run
as Vercel serverless functions. **API keys stay server-side and never reach the browser.**

`api/_lib/llm.ts` holds an ordered fallback chain — Groq, then Cerebras, then Gemini, then
OpenRouter. If one is rate limited or has deleted a model, the next is tried. You only need
**one** key for the feature to work; more keys mean more resilience.

Get free keys from [console.groq.com](https://console.groq.com),
[aistudio.google.com](https://aistudio.google.com),
[cloud.cerebras.ai](https://cloud.cerebras.ai) or [openrouter.ai](https://openrouter.ai).

**Locally**, put them in `.env` in the project root (git-ignored, read by `npm run dev:full`).
**On Vercel**, add them under Settings → Environment Variables and redeploy.

| Variable | Needed for |
| --- | --- |
| `GROQ_API_KEY` | Groq — fastest, recommended as primary |
| `CEREBRAS_API_KEY` | Cerebras fallback |
| `GEMINI_API_KEY` | Google AI Studio fallback |
| `OPENROUTER_API_KEY` | OpenRouter fallback |

### Keeping the provider list alive

Free providers retire models without much notice — `llama-3.3-70b-versatile` was removed
from Groq during this project, and the fallback chain absorbed it with no user impact. If a
provider starts failing, check what it currently offers and prune dead entries from
`PROVIDERS` in `api/_lib/llm.ts`:

```bash
curl https://api.groq.com/openai/v1/models -H "Authorization: Bearer $GROQ_API_KEY"
```

---

## Enabling Google sign-in

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor → New query**, paste the contents of `supabase/schema.sql` and run it.
   This creates the progress table and the Row Level Security policies that ensure a user
   can only ever read and write their own row.
3. In **Authentication → Providers → Google**, enable Google and paste in a Client ID and
   Secret from a Google Cloud OAuth 2.0 credential. Supabase shows the exact callback URL
   to paste into Google Cloud.
4. In **Authentication → URL Configuration**, add your site URL and `<your-site>/account`
   as a redirect URL.
5. In Vercel, add these two environment variables from Supabase's **Settings → API**:

   | Variable | Where to find it |
   | --- | --- |
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_ANON_KEY` | Project API keys → `anon` / publishable |

6. Redeploy. The sign-in button appears automatically.

The anon key is a **publishable** key and is safe in the browser — Row Level Security on the
server is what protects the data. It is not a secret in the way an LLM key is.

To test sign-in locally, create `public/auth-config.json` (git-ignored) containing:

```json
{ "supabaseUrl": "https://xxxx.supabase.co", "supabaseAnonKey": "eyJ..." }
```

---

## Privacy

- Signed out, nothing leaves your browser. No account, no tracking, no analytics.
- Signed in, only your email, quiz results and seen-question ids are stored in Supabase.
- **No personal data is ever put in an AI prompt.** The evaluators receive the question and
  your typed answer and nothing else — no name, no email, no identifier. This is enforced
  in `api/evaluate-answer.ts` and `api/evaluate-scenario.ts`, which read only those fields.
- What you type into the mock interview and scenario practice is not stored anywhere.

---

## Deploying to Vercel (free)

1. Push this folder to a GitHub repository.
2. At [vercel.com](https://vercel.com), **Add New → Project**, and select the repository.
3. `vercel.json` already sets the build command and the SPA rewrites, so accept the
   defaults and click **Deploy**.
4. Add the environment variables above for the features you want, then redeploy.

Every push to the main branch redeploys automatically.

---

## Where things live

```
src/                       The Angular app (everything the browser runs)
  app/core/                Models, question pool, quiz state, storage, auth, sync
  app/features/            One folder per screen
public/data/questions/     One JSON file per skillset, plus index.json
public/data/               Study guides and Phase 2 practice content
api/                       Vercel serverless functions — LLM keys live here only
api/_lib/llm.ts            Multi-provider fallback chain
scripts/                   Maintenance scripts (pool index, build-time config)
supabase/schema.sql        Database table and Row Level Security policies
docs/project-brief.md      The original project brief
```

The files left in the root — `package.json`, `angular.json`, `vercel.json`, the three
`tsconfig*.json` files, `.editorconfig`, `.prettierrc`, `.gitignore` — have to stay there.
Angular, npm, TypeScript and Vercel all look for them in the project root by name, so
moving them into a folder would break the build.

---

## Built with

- **Angular 22** (standalone components, signals, zoneless change detection)
- **CoreUI for Angular 5.7** with Bootstrap 5 — free, MIT-licensed, light theme
- **Supabase** for optional auth and progress sync

> The Project Brief named ArchitectUI. Its free edition has no Angular 22 build, so the
> project uses CoreUI Angular instead — the swap the brief pre-approved.

---

## Status

| Area | State |
| --- | --- |
| Phase 1 quiz app | Complete |
| GenAI & LLM Testing skillset | Complete — 90 questions (30 per difficulty) |
| Phase 2 evaluators | Built; needs an LLM API key to run |
| Google sign-in and progress sync | Built; needs a Supabase project to run |
| Question pool | Complete — 630 questions, 90 per skillset (30 per difficulty) |

### Remaining work

None outstanding for Phase 1 or Phase 2 features. Two things still need *your*
credentials before they can run:

- **Phase 2 evaluators** need an LLM API key (see "Enabling the Phase 2 evaluators").
- **Google sign-in** needs a Supabase project (see "Enabling Google sign-in").

Both have been built and compile cleanly, but neither has been exercised against a
live service yet, so treat the first run of each as a verification step.
