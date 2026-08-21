# QA Interview Preparation — Project Brief

> Full spec + decisions for an IDE assistant (Claude Code / Cursor / Copilot)
> to build from. Read this file first, then start at "First task for the IDE
> assistant" near the bottom. The project owner is NOT a web developer —
> explain each step clearly and prefer running/fixing commands in place over
> handing over code to place manually.

---

## 1. What this is
A **free, non-commercial web app** to help QA professionals prepare for
interviews. Built for the QA community as a real product, grown
incrementally. No ads, no payments, no revenue — this keeps it eligible for
free hosting tiers (see Hosting section).

## 2. Hard rules (do not violate)
- **Framework: Angular 22 (latest).** Do NOT use AngularJS 1.x — it is
  end-of-life since 2021 and has unpatched security vulnerabilities.
- **Admin theme: ArchitectUI Angular** (free edition, Angular 22, Bootstrap 5).
  Light theme, clean/professional. [Owner may swap to CoreUI Angular for
  Angular 22 if preferred — also free, accessibility-focused.]
- **All LLM API keys live SERVER-SIDE ONLY**, never in Angular client code.
  Use a small backend (Vercel serverless functions) to proxy LLM calls.
- **No user personal data (emails, names) is ever sent inside an LLM prompt.**
  Free LLM tiers may train on prompts — keep them content-only.
- **No feature may require paid infrastructure** (see "Deferred" list).

## 3. Tech stack (all free tiers)
- Frontend: Angular 22 + ArchitectUI (Bootstrap 5), light theme.
- Backend: Vercel serverless functions (Node) to proxy LLM calls + serve
  the question pool.
- Hosting: Vercel Hobby (free, non-commercial). Free `*.vercel.app` domain;
  custom domain optional (~$10-15/yr from a registrar, not required).
- Storage (Phase 1): NO database. Question pool bundled/served as JSON.
  User progress kept in the browser's **localStorage** (no accounts, no
  privacy burden, no cost).
- LLM providers (all free, no credit card) — used with FALLBACK, see below.

## 4. LLM provider strategy — multi-provider fallback (IMPORTANT)
Do NOT hardcode a single model — free providers sometimes delete models
overnight. Keep provider+model as an editable **config list** and cascade on
rate-limit (429) or error.

Recommended roles:
- **Question-bank generation (batch, off-peak):** Google AI Studio (Gemini
  Flash, ~1,500 req/day, 1M context) as primary; Cerebras (~1M tokens/day)
  as secondary. Both handle big batches well.
- **Live evaluator calls (mock interview, scenario — Phase 3):** Groq
  (fastest; ~6,000 TPM, ~1,000 req/day) primary; fall back to
  Gemini/Cerebras.
- Optional simplification: **OpenRouter** — one key routes to many free
  models; less code, slightly less control.

Fallback cascade example (pseudocode):
```
providers = [gemini_flash, cerebras_llama, groq_llama_70b, groq_gpt_oss_120b]
for p in providers:
    try: return call(p, prompt)
    except RateLimited or ModelUnavailable: continue
# if all exhausted → serve from existing pool and retry generation later
```
Groq per-model buckets are separate, so model-cascade within Groq also works.
Multiple ACCOUNTS to dodge limits violates ToS — do NOT do that. Model/
provider fallback within legit accounts is fine.

## 5. Question freshness — ROTATING SELF-REPLENISHING POOL (not static, not live-per-user)
Owner does NOT want static questions. Live per-user generation does NOT scale
on free tiers (Groq ~6k TPM ≈ 1 quiz/minute → users would queue/error).
Solution:
1. A **scheduled job runs once/day** (off-peak) and generates a batch of new
   questions via the LLM fallback chain, appending them to a growing pool
   (JSON store).
2. Users pull quizzes **from the pool** with randomization + "don't repeat
   what this user has already seen" (tracked in localStorage). Instant load,
   no rate-limit risk, scales to any number of users.
3. Pool grows and rotates daily — fresh, current, never-repeating per user,
   genuinely AI-generated. This IS the "refreshes daily" feature.

**Free scheduling note:** Vercel Hobby has no reliable free cron. Use a FREE
external scheduler to ping the generation endpoint once/day — e.g. GitHub
Actions on a schedule, or cron-job.org — OR run the generation script
locally/manually to top up the pool. All free.

Human-in-the-loop: AI questions can be subtly wrong. The owner (a QA expert)
should review new pool additions before they go live. LLM = volume, human =
quality. A simple "pending review" flag on new questions supports this.

---

## 6. BUILD APPROACH: PHASED. Build Phase 1 completely first.

### PHASE 1 (BUILD FIRST) — 100% free, no database, no login, no email
- Select QA skillset: Functional, Automation, Performance, Security, SDET,
  API Testing.
- Select difficulty: Beginner / Intermediate / Expert (filter).
- Take quiz: 30 questions, 30-minute countdown timer.
- MCQ, 4 options, one correct.
- On finish: score + per-question explanations + study guideline for that
  skillset.
- Questions served from the rotating JSON pool (randomized, non-repeating
  per user via localStorage).
- Progress/history saved to localStorage (returning users see past results).
- Results: "Download as PDF" / "Copy results" (client-side). NO email service.

### PHASE 2 — still free, add only if users want it
- Live evaluator features via Groq (small, fast calls within free limits):
  - **Mock Interview evaluator** (LLM scores typed answers + feedback).
  - **Scenario-based evaluator** (LLM assesses reasoning on real QA scenarios).

### PHASE 3 — optional, still designed to stay free
- Real accounts (Supabase or Clerk free tier — email + Google) IF progress-
  across-devices is genuinely requested. Adds a DB dependency; only do it on
  demand. Until then, localStorage is enough.

### Static content pages (cheap, add anytime): flashcards, curated question
### bank, case studies, study guidelines. All free static content.

### DEFERRED / DO NOT BUILD (need paid infra or don't run on free hosting)
- **Live in-browser code execution (Java/Python/C#)** — needs a paid sandbox
  server; Vercel can't run it. Instead: embed Monaco editor as a read/write
  SCRATCHPAD and LINK OUT to LeetCode/HackerRank to actually run code.
- **Discussion forum** — needs always-on DB + moderation; empty forums look
  dead. Instead: link to Ministry of Testing, r/QualityAssurance.
- **Email delivery of results** — free email caps are low + deliverability
  pain. Use client-side PDF/copy instead.
- **Resume/portfolio builder** — a whole separate product.

---

## 7. LLM PROMPTS (the core AI implementation)

### Prompt A — Quiz Question Generator (run in BATCHES to fill the pool)
Use temperature ~0.7 for variety. Force JSON output.
SYSTEM:
You are a Senior QA Interview Coach who designs assessment questions for QA
professionals. Generate high-quality multiple-choice quiz questions tailored
to a specific QA skillset and difficulty level.
Skillsets: Functional Testing, Test Automation, Performance Testing, Security
Testing, SDET, API Testing, Mobile Testing, Agile/QA Process.
Difficulty:
- BEGINNER: fundamentals/definitions/basic tools (0-2 yrs).
- INTERMEDIATE: applied knowledge, trade-offs, debugging, framework design (2-5 yrs).
- EXPERT: architecture, strategy, edge cases, tool internals (5+ yrs).
Rules:
- Exactly 4 options, exactly one correct.
- Distractors must be plausible (no silly options).
- Match difficulty precisely.
- Explain WHY correct is right AND why the top distractor is wrong.
- Reflect current 2026 practice (Playwright/Cypress, CI/CD, shift-left).
- No repeated stems; vary topics. Tag each question with a sub_topic.
Return ONLY valid JSON:
{
  "skillset": "<echo>",
  "difficulty": "<echo>",
  "questions": [
    { "id": <int>, "sub_topic": "<string>", "question": "<stem>",
      "options": {"A":"...","B":"...","C":"...","D":"..."},
      "correct_answer": "A|B|C|D",
      "explanation": "<why right; why top distractor wrong>",
      "difficulty": "<echo>" }
  ]
}
USER TEMPLATE:
Generate {count} questions. Skillset: {skillset}. Difficulty: {difficulty}.
Avoid these sub-topics if possible: {seen_subtopics}. Variety seed: {timestamp}.

### Prompt B — Study Guideline Generator (batch, cache as static per skillset)
SYSTEM:
You are a QA career advisor. Given a QA skillset, produce a current (2026)
interview study guide. Return ONLY valid JSON:
{
  "skillset": "<echo>",
  "market_summary": "<2-3 sentences on demand/trends>",
  "must_know_tools": ["..."],
  "core_concepts": ["..."],
  "study_roadmap": [{"phase":"Week 1-2","focus":"...","resources_type":"..."}],
  "common_interview_topics": ["..."],
  "red_flags_to_avoid": ["..."]
}

### Prompt C — Mock Interview Evaluator (Phase 2, live, temperature ~0.2)
SYSTEM:
You are a seasoned QA Hiring Manager conducting a mock interview. Evaluate the
candidate's answer honestly and constructively. Return ONLY valid JSON:
{ "score": <1-10>, "strengths": ["..."], "gaps": ["..."],
  "improvement_tip": "<one actionable tip>",
  "model_answer_outline": ["..."], "follow_up_question": "<or null>" }
USER TEMPLATE:
Role: {role}. Skillset: {skillset}. Question: "{question}".
Candidate's answer: "{answer}". Evaluate.

### Prompt D — Scenario-Based Evaluator (Phase 2, live, temperature ~0.2)
SYSTEM:
You are a QA Lead evaluating how a candidate reasons through real-world testing
scenarios. There is rarely one right answer; assess reasoning, prioritization,
and trade-off awareness. Return ONLY valid JSON:
{ "reasoning_score": <1-10>, "what_worked": ["..."], "blind_spots": ["..."],
  "expert_approach": ["<ordered steps>"], "key_takeaway": "<single lesson>" }
USER TEMPLATE:
Scenario: "{scenario}". Candidate's response: "{response}". Evaluate.

Seed scenarios:
- CI pipeline: 15 of 200 tests fail randomly with no code changes. Handle it.
- Critical feature ships in 2 days; hard-to-reproduce intermittent bug. What now?
- Requirements say "system should be fast." Test performance. How?
- Developer says "works on my machine" about your bug. Handle it.

---

## 8. Engineering guardrails
- Force JSON: use each provider's JSON/structured-output mode where available;
  otherwise instruct "return ONLY valid JSON" and parse defensively (strip
  ``` fences, try/catch).
- Temperatures: generation (A) ~0.7 for variety; evaluators (C, D) ~0.2 for
  consistency.
- Provider/model as CONFIG LIST with fallback (see section 4).
- Vercel Hobby function timeout is ~10s — keep live prompts tight, show a
  loading state, use a fast model for live calls (Groq).
- Keep API keys in environment variables (Vercel project env), never in repo.

---

## 9. First task for the IDE assistant
1. Set up a new **Angular 22** project in this folder using the **ArchitectUI
   free template** as the base. Run `npm install`, start the dev server, and
   confirm the light-theme shell loads. Explain each command for a
   non-developer; if `npm install` errors, read the error and fix it.
2. Scaffold **Phase 1 ONLY**:
   - a skillset + difficulty selection screen,
   - a quiz screen with a 30-minute countdown timer and 30 MCQs,
   - a results screen (score + explanations),
   - load questions from a local JSON pool file (start with a small sample
     pool; the batch-generation workflow comes later),
   - save results/seen-questions to localStorage.
3. Do NOT build Phases 2-3, code execution, forum, email, or accounts yet.
4. After Phase 1 runs locally, help deploy to Vercel (Hobby, free) and
   confirm the live URL works.

Come back to the planning chat to design the batch-generation workflow and
the Phase 2 evaluators once Phase 1 is running.
