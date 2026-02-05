import { access } from 'node:fs/promises';
import path from 'node:path';

const requiredFiles = [
  'apps/overwolf-app/package.json',
  'docs/OVERWOLF_QA_CHECKLIST.md',
  'docs/OPERATIONS_RUNBOOK.md',
  '.github/workflows/ci.yml'
];

const missing = [];

for (const file of requiredFiles) {
  try {
    await access(path.resolve(process.cwd(), file));
  } catch {
    missing.push(file);
  }
}

if (missing.length > 0) {
  console.error('Release checklist failed. Missing required files:');
  for (const file of missing) {
    console.error(`- ${file}`);
  }
  process.exit(1);
}

console.log('Release checklist passed. Baseline artifacts are present.');
