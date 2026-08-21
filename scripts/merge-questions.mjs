/**
 * Merges a batch of new questions into a skillset's pool file.
 *
 *   node scripts/merge-questions.mjs <skillset> <batch.json>
 *
 * The batch file is a plain JSON array of question objects. Existing questions
 * are kept and new ids are appended; a duplicate id is an error rather than a
 * silent overwrite, because ids are what drive "don't repeat for this user".
 *
 * Run `npm run pool:index` afterwards to validate and refresh the counts.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [skillset, batchPath] = process.argv.slice(2);
if (!skillset || !batchPath) {
  console.error('Usage: node scripts/merge-questions.mjs <skillset> <batch.json>');
  process.exit(1);
}

const poolPath = join(process.cwd(), 'public', 'data', 'questions', `${skillset}.json`);
const pool = JSON.parse(await readFile(poolPath, 'utf8'));
const batch = JSON.parse(await readFile(batchPath, 'utf8'));

if (!Array.isArray(batch)) {
  console.error('The batch file must contain a JSON array of questions.');
  process.exit(1);
}

const existing = new Set(pool.questions.map((q) => q.id));
const duplicates = batch.filter((q) => existing.has(q.id)).map((q) => q.id);
if (duplicates.length) {
  console.error(`Duplicate ids, nothing written: ${duplicates.join(', ')}`);
  process.exit(1);
}

pool.questions.push(...batch);
pool.generated_at = new Date().toISOString().slice(0, 10);
await writeFile(poolPath, JSON.stringify(pool, null, 2) + '\n');

const byDifficulty = {};
for (const q of pool.questions) byDifficulty[q.difficulty] = (byDifficulty[q.difficulty] ?? 0) + 1;
console.log(`${skillset}: added ${batch.length}, now ${pool.questions.length}`);
console.log(' ', JSON.stringify(byDifficulty));
