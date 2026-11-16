#!/usr/bin/env node
// Usage: npm run check-env            (reads .env.local, then .env, then process env)
//        npm run check-env -- --file .env.production
import { readFileSync, existsSync } from 'node:fs';
import { checkEnv } from '../lib/env.js';

function parse(file) {
  const out = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}

const i = process.argv.indexOf('--file');
const file = i > -1 ? process.argv[i + 1] : ['.env.local', '.env'].find((f) => existsSync(f));
const env = { ...process.env, ...(file ? parse(file) : {}) };
const issues = checkEnv(env);
console.log(`Checking ${file ?? 'process environment'} (values are never printed)\n`);
for (const { level, message } of issues) console.log(`${level === 'error' ? '✖' : '!'} ${message}`);
if (!issues.length) console.log('✔ All required variables are set and no secrets are exposed to the browser.');
process.exit(issues.some((x) => x.level === 'error') ? 1 : 0);
