// Environment checks shared by the app and scripts/check-env.mjs.
export const REQUIRED = {
  NEXT_PUBLIC_SUPABASE_URL: 'public',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public',
  NEXT_PUBLIC_SITE_URL: 'public',
  SUPABASE_SERVICE_ROLE_KEY: 'server',
  STRIPE_SECRET_KEY: 'server',
  STRIPE_WEBHOOK_SECRET: 'server',
  STRIPE_PRICE_ID: 'server',
};

const SECRET_PATTERNS = [
  { re: /^sk_(live|test)_/, what: 'a Stripe secret key' },
  { re: /^rk_(live|test)_/, what: 'a Stripe restricted key' },
  { re: /^whsec_/, what: 'a Stripe webhook secret' },
  { re: /^sb_secret_/, what: 'a Supabase secret key' },
];

function jwtRole(value) {
  const parts = String(value).split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role ?? null;
  } catch {
    return null;
  }
}

/** Returns a list of { level: 'error' | 'warn', message } for an env object. */
export function checkEnv(env) {
  const issues = [];
  for (const name of Object.keys(REQUIRED)) {
    if (!env[name]) issues.push({ level: 'error', message: `${name} is not set` });
  }
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith('NEXT_PUBLIC_') || !value) continue;
    for (const { re, what } of SECRET_PATTERNS) {
      if (re.test(value)) issues.push({ level: 'error', message: `${name} holds ${what}. NEXT_PUBLIC_ values ship to every browser.` });
    }
    if (jwtRole(value) === 'service_role') {
      issues.push({ level: 'error', message: `${name} holds the Supabase SERVICE ROLE key. It bypasses RLS; keep it server-only.` });
    }
  }
  const stripeKey = env.STRIPE_SECRET_KEY || '';
  if (stripeKey.startsWith('sk_live_') && (env.NEXT_PUBLIC_SITE_URL || '').includes('localhost')) {
    issues.push({ level: 'warn', message: 'Live Stripe key with a localhost site URL. Use test keys locally.' });
  }
  if (env.NEXT_PUBLIC_SITE_URL && !/^https:\/\//.test(env.NEXT_PUBLIC_SITE_URL) && !env.NEXT_PUBLIC_SITE_URL.includes('localhost')) {
    issues.push({ level: 'warn', message: 'NEXT_PUBLIC_SITE_URL should be https:// in production.' });
  }
  return issues;
}

/** Throw a readable error if a required variable is missing (used at runtime). */
export function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
  return v;
}
