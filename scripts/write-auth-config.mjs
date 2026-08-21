/**
 * Writes auth-config.json into the built site from environment variables.
 *
 * Angular compiles to static files, so it cannot read environment variables at
 * runtime. This runs after `ng build` and drops a small JSON file next to
 * index.html that the app fetches on startup.
 *
 * Both values are safe to expose: the Supabase anon key is a publishable key,
 * and Row Level Security (see supabase/schema.sql) is what actually protects
 * the data. LLM provider keys are never written here — those stay in the
 * serverless functions under /api.
 *
 * If the variables are not set, no file is written and the app runs in guest
 * mode with sign-in hidden, which is a fully supported state.
 */
import { access, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUTPUT_DIR = join(process.cwd(), 'dist', 'interview-ready-hub', 'browser');
const OUTPUT_FILE = join(OUTPUT_DIR, 'auth-config.json');

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY ?? '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.log(
    'SUPABASE_URL / SUPABASE_ANON_KEY not set — skipping auth-config.json. ' +
      'The site will run in guest mode with sign-in hidden.',
  );
  process.exit(0);
}

try {
  await access(OUTPUT_DIR);
} catch {
  console.error(`Build output not found at ${OUTPUT_DIR}. Run "npm run build" first.`);
  process.exit(1);
}

await writeFile(
  OUTPUT_FILE,
  JSON.stringify({ supabaseUrl, supabaseAnonKey }, null, 2) + '\n',
);

console.log(`Wrote ${OUTPUT_FILE} (sign-in enabled).`);
