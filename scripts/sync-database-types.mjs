import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import 'dotenv/config';

const projectId = process.env.SUPABASE_PROJECT_ID?.trim();

if (!projectId) {
  throw new Error('SUPABASE_PROJECT_ID is required in .env');
}

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const supabaseCli = resolve(
  projectRoot,
  'node_modules',
  'supabase',
  'dist',
  'supabase.js',
);
const outputFile = resolve(projectRoot, 'src', 'database.types.ts');

const databaseTypes = execFileSync(
  process.execPath,
  [
    supabaseCli,
    'gen',
    'types',
    'typescript',
    '--project-id',
    projectId,
    '--schema',
    'public',
  ],
  {
    cwd: projectRoot,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    stdio: ['inherit', 'pipe', 'inherit'],
  },
);

writeFileSync(outputFile, databaseTypes, 'utf8');
console.log('\x1b[32m✓ Sync với database thành công.\x1b[0m');
