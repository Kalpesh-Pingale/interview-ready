/**
 * Rebuilds public/data/questions/index.json from the per-skillset question files.
 *
 * Run it after adding or approving questions:
 *
 *   npm run pool:index
 *
 * It also validates every question and refuses to write a broken index, so it
 * doubles as a lint step for hand-written or LLM-generated additions.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const QUESTIONS_DIR = join(process.cwd(), 'public', 'data', 'questions');
const INDEX_FILE = join(QUESTIONS_DIR, 'index.json');

const SKILLSETS = [
  'functional',
  'automation',
  'performance',
  'security',
  'sdet',
  'api',
  'genai',
];
const DIFFICULTIES = ['beginner', 'intermediate', 'expert'];
const OPTION_KEYS = ['A', 'B', 'C', 'D'];

const problems = [];
const counts = {};
const seenIds = new Set();
let approved = 0;
let pending = 0;

const files = (await readdir(QUESTIONS_DIR)).filter(
  (f) => f.endsWith('.json') && f !== 'index.json',
);

for (const file of files.sort()) {
  const skillset = file.replace(/\.json$/, '');
  if (!SKILLSETS.includes(skillset)) {
    problems.push(`${file}: "${skillset}" is not a known skillset`);
    continue;
  }

  const pool = JSON.parse(await readFile(join(QUESTIONS_DIR, file), 'utf8'));
  const questions = pool.questions ?? [];
  counts[skillset] = Object.fromEntries(DIFFICULTIES.map((d) => [d, 0]));

  for (const q of questions) {
    const where = `${file} #${q.id ?? '(no id)'}`;

    if (!q.id) problems.push(`${where}: missing id`);
    else if (seenIds.has(q.id)) problems.push(`${where}: duplicate id`);
    else seenIds.add(q.id);

    if (q.skillset !== skillset) problems.push(`${where}: skillset is "${q.skillset}"`);
    if (!DIFFICULTIES.includes(q.difficulty)) problems.push(`${where}: bad difficulty`);
    if (!q.sub_topic) problems.push(`${where}: missing sub_topic`);
    if (!q.question) problems.push(`${where}: missing question text`);
    if (!q.explanation) problems.push(`${where}: missing explanation`);

    const options = q.options ?? {};
    if (Object.keys(options).length !== 4) problems.push(`${where}: needs exactly 4 options`);
    for (const key of OPTION_KEYS) {
      if (typeof options[key] !== 'string' || !options[key].trim()) {
        problems.push(`${where}: option ${key} is empty or missing`);
      }
    }
    if (!OPTION_KEYS.includes(q.correct_answer)) {
      problems.push(`${where}: correct_answer must be A, B, C or D`);
    }

    const status = q.status ?? 'approved';
    // Only approved questions are counted — the index drives what users are
    // told is available, and pending_review questions are invisible to them.
    if (status === 'approved') {
      approved++;
      if (counts[skillset][q.difficulty] !== undefined) counts[skillset][q.difficulty]++;
    } else if (status === 'pending_review') {
      pending++;
    } else {
      problems.push(`${where}: unknown status "${status}"`);
    }
  }
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s) found — index NOT written:\n`);
  for (const p of problems.slice(0, 50)) console.error(`  - ${p}`);
  if (problems.length > 50) console.error(`  … and ${problems.length - 50} more`);
  process.exit(1);
}

await writeFile(
  INDEX_FILE,
  JSON.stringify(
    { version: 1, generated_at: new Date().toISOString().slice(0, 10), counts },
    null,
    2,
  ) + '\n',
);

console.log(`Wrote ${INDEX_FILE}`);
console.log(`  ${approved} approved question(s), ${pending} awaiting review\n`);
for (const skillset of SKILLSETS) {
  const perDifficulty = counts[skillset];
  if (!perDifficulty) {
    console.log(`  ${skillset.padEnd(12)} (no file yet)`);
    continue;
  }
  const total = DIFFICULTIES.reduce((sum, d) => sum + perDifficulty[d], 0);
  const detail = DIFFICULTIES.map((d) => `${d} ${perDifficulty[d]}`).join(', ');
  console.log(`  ${skillset.padEnd(12)} ${String(total).padStart(3)}   (${detail})`);
}
