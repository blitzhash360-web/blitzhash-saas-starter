import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEnv } from '../lib/env.js';

const good = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_abc',
  NEXT_PUBLIC_SITE_URL: 'https://app.example.com',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_abc',
  STRIPE_SECRET_KEY: 'sk_test_abc',
  STRIPE_WEBHOOK_SECRET: 'whsec_abc',
  STRIPE_PRICE_ID: 'price_abc',
};

test('a correct env has no issues', () => {
  assert.deepEqual(checkEnv(good), []);
});

test('missing variables are errors', () => {
  const issues = checkEnv({ ...good, STRIPE_PRICE_ID: '' });
  assert.ok(issues.some((i) => i.level === 'error' && i.message.includes('STRIPE_PRICE_ID')));
});

test('a Stripe secret key in a NEXT_PUBLIC_ variable is caught', () => {
  const issues = checkEnv({ ...good, NEXT_PUBLIC_STRIPE_KEY: 'sk_live_123' });
  assert.ok(issues.some((i) => i.message.includes('NEXT_PUBLIC_STRIPE_KEY')));
});

test('the Supabase service role JWT in a NEXT_PUBLIC_ variable is caught', () => {
  const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  const issues = checkEnv({ ...good, NEXT_PUBLIC_SUPABASE_ANON_KEY: `eyJhbGciOiJIUzI1NiJ9.${payload}.sig` });
  assert.ok(issues.some((i) => i.message.includes('SERVICE ROLE')));
});
