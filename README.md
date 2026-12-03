# BlitzHash SaaS Starter

**A Next.js + Supabase + Stripe starter for AI-built SaaS apps, with the parts AI tools usually get wrong already done right: Row Level Security on every table, users who can't make themselves admin, and Stripe webhooks that are signature-checked and safe to retry. 28 tests prove it in CI.**

[![License: MIT](https://img.shields.io/badge/license-MIT-teal.svg)](LICENSE)
[![CI](https://github.com/blitzhash360-web/blitzhash-saas-starter/actions/workflows/ci.yml/badge.svg)](https://github.com/blitzhash360-web/blitzhash-saas-starter/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black.svg)
![Supabase](https://img.shields.io/badge/Supabase-RLS%20tested-3ECF8E.svg)
![Stripe](https://img.shields.io/badge/Stripe-verified%20webhooks-635BFF.svg)
[![GitHub stars](https://img.shields.io/github/stars/blitzhash360-web/blitzhash-saas-starter?style=social)](https://github.com/blitzhash360-web/blitzhash-saas-starter/stargazers)

![npm test output](docs/screenshot.png)
<sub>`npm test` runs the real SQL migration inside an in-process Postgres (PGlite) and attacks it the way a signed-in user with your public key could. No Docker and no Supabase project needed.</sub>

## Using an AI coding agent? Paste this prompt

```text
Start a new SaaS from https://github.com/blitzhash360-web/blitzhash-saas-starter by following its AGENTS.md completely (every step, not just the install), then run the verification steps and tell me the results.
```

Works with Cursor, Claude Code, Codex, Copilot, Windsurf and other agents that read [`AGENTS.md`](AGENTS.md), which holds the full step-by-step procedure, a Definition of done and rollback steps.

## Quick start (3 steps)

```bash
# 1. Get the code (or click "Use this template" on GitHub)
npx -y degit blitzhash360-web/blitzhash-saas-starter my-saas && cd my-saas && npm install

# 2. See the security tests pass on your machine (no accounts needed)
npm test

# 3. Add your keys, then run it
cp .env.example .env.local && npm run check-env && npm run dev
```

For step 3 you need a Supabase project and a Stripe account (test mode is fine). [Full setup](#setup-about-10-minutes) below.

## Who it's for

Founders building with Lovable, Bolt, Cursor, v0 or Replit who want a paid SaaS on Supabase and Stripe, and don't want to find out later that any user could read the whole database or grant themselves a paid plan. Start from this, or point your AI tool at [`AGENTS.md`](AGENTS.md) and ask it to copy the patterns into your app.

## What's inside

| Part | What it does | Where |
|---|---|---|
| Auth | Email + password sign-up and sign-in, email confirmation, sign-out, session refresh. Uses `getUser()` (checks the token with Supabase) instead of trusting the cookie. Same-site redirects only. | `app/login`, `app/auth`, `proxy.ts` |
| Roles | `member` and `admin`. Admin page lists users and changes roles. Users cannot change their own role: no column grant **and** a trigger that blocks it. | `app/admin`, migration |
| RLS | Enabled on every table. Users read only their own rows, admins read all, logged-out visitors read nothing, billing tables are server-write-only. | `supabase/migrations/` |
| Payments | Stripe Checkout for subscriptions and the Customer Portal. The price comes from the server, never the browser. Cross-site form posts are rejected. | `app/api/stripe/checkout`, `portal` |
| Webhooks | Raw-body signature check, 5-minute replay window, idempotent (each event id applied once), failed events are released so Stripe's retry works. The plan changes **only** here. | `app/api/stripe/webhook`, `lib/billing.js` |
| Env safety | `npm run check-env` fails if a secret key sits in a `NEXT_PUBLIC_` variable (which ships to every browser), including the Supabase service role key. | `scripts/check-env.mjs` |
| Headers | HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`. | `next.config.mjs` |
| Deploy | Dockerfile (standalone, non-root), `render.yaml`, `railway.json`. Works on Vercel as is. | repo root |
| AI rules | `AGENTS.md`: tells your AI tool to enable RLS and add a test for every new table, never mark users paid from the browser, and keep secrets server-side. | `AGENTS.md` |

## What the tests prove

`npm test` (28 tests, about 15 seconds):

- every table in `public` has RLS enabled (add a table without it and CI goes red)
- a user sees only their own profile and subscription; anon sees nothing
- a user cannot make themselves admin, even if someone later loosens the column grants
- a user cannot insert or edit a subscription (no self-granted paid plans)
- `customers` and `stripe_events` are server-only
- forged signatures, edited bodies, replays older than 5 minutes and missing secrets are rejected
- the same Stripe event delivered twice is applied once; a failed event can be retried
- both the new and the older Stripe API shapes for `current_period_end` work
- secrets in `NEXT_PUBLIC_` variables are caught

CI also runs `npm run build` on Node 22 and 24.

## Setup (about 10 minutes)

1. **Supabase.** Create a project. In the SQL editor, run `supabase/migrations/20261116000000_init.sql` (or `supabase link && supabase db push` with the Supabase CLI). Copy the project URL, the anon/publishable key and the service role/secret key into `.env.local`. Under Authentication > URL Configuration, add `http://localhost:3000/auth/callback` and your production `/auth/callback` URL.
2. **Stripe.** In test mode, create a product with a recurring price and copy the `price_...` id to `STRIPE_PRICE_ID`. Copy your secret key to `STRIPE_SECRET_KEY`. Turn on the Customer Portal in Stripe settings.
3. **Webhooks locally.** `stripe listen --forward-to localhost:3000/api/stripe/webhook` and copy the `whsec_...` it prints to `STRIPE_WEBHOOK_SECRET`. In production, add an endpoint for `https://YOUR-DOMAIN/api/stripe/webhook` with the events `checkout.session.completed` and `customer.subscription.created`, `.updated`, `.deleted`.
4. **Your first admin.** Sign up, then in the Supabase SQL editor: `update public.profiles set role = 'admin' where email = 'you@example.com';`
5. `npm run check-env && npm run dev`, sign up, click **Upgrade to Pro**, pay with `4242 4242 4242 4242`, and watch the plan change on the dashboard.

## Deploy

- **Vercel:** import the repo and add the 7 variables from `.env.example`.
- **Railway:** new project from this repo; `railway.json` builds the Dockerfile. Add the variables.
- **Render:** new Blueprint from this repo; `render.yaml` asks for each variable.
- **Any server:** `docker build -t my-saas . && docker run -p 3000:3000 --env-file .env.local my-saas`

Set `NEXT_PUBLIC_SITE_URL` to your real `https://` domain and switch Stripe to live keys only when you launch.

## Going to production? What this doesn't cover

This starter gets you roughly 70% of the way to a launch-ready SaaS. The rest depends on your app, and it's where AI-built apps usually break:

- **Your own tables and policies.** Every table you add needs its own RLS policies and tests. Multi-tenant (teams/orgs) access is a different design and is not included here.
- **Rate limiting and abuse.** Sign-up, login and checkout have no rate limits beyond Supabase Auth's defaults. Add bot protection (for example Cloudflare Turnstile) before you run ads.
- **Email.** Supabase's built-in email is for testing. Use your own SMTP with SPF/DKIM before launch.
- **Content Security Policy.** Headers are set, but a CSP that fits your scripts and Stripe needs tuning per app.
- **Billing edge cases.** Failed payments and dunning, proration, taxes, invoices, refunds, multiple plans and seats.
- **Backups and recovery.** Point-in-time recovery, tested restores and a plan for a leaked key.
- **Monitoring.** Error tracking, webhook failure alerts, uptime checks and logs you can search.
- **Scale and cost.** Indexes for your real queries, connection pooling, caching, and keeping your Supabase and hosting bills in check as you grow.

Want a senior team to check it before real users and real money arrive? Book a **15-minute launch review at [blitzhash.com/check](https://blitzhash.com/check?utm_source=github&utm_medium=readme&utm_campaign=blitzhash-saas-starter)**.

## Related BlitzHash tools

- [supabase-rls-check](https://github.com/blitzhash360-web/supabase-rls-check): scan a Supabase schema for missing or weak RLS.
- [blitzhash-launch-ready-check](https://github.com/blitzhash360-web/blitzhash-launch-ready-check): score a live URL for launch readiness.
- [blitzhash-architecture-review](https://github.com/blitzhash360-web/blitzhash-architecture-review): plain-English architecture report for your codebase.
- [blitzhash-vibe-coding-rules](https://github.com/blitzhash360-web/blitzhash-vibe-coding-rules): rules that make your AI tool write secure code by default.

## Credits

Original BlitzHash code under the MIT license. No upstream code is vendored. It is built with [Next.js](https://github.com/vercel/next.js) (MIT), [@supabase/ssr](https://github.com/supabase/ssr) and [supabase-js](https://github.com/supabase/supabase-js) (MIT), [stripe-node](https://github.com/stripe/stripe-node) (MIT) and, for tests only, [PGlite](https://github.com/electric-sql/pglite) (Apache-2.0). The patterns follow the public Supabase SSR and RLS docs and Stripe's webhook docs. [vercel/nextjs-subscription-payments](https://github.com/vercel/nextjs-subscription-payments) (MIT) is a related, broader starter worth a look. This is an independent project, not affiliated with or endorsed by Vercel, Supabase or Stripe.

---

Want a person to read your results? 15-minute launch review: [blitzhash.com/check?utm_source=github&utm_medium=readme&utm_campaign=blitzhash-saas-starter](https://blitzhash.com/check?utm_source=github&utm_medium=readme&utm_campaign=blitzhash-saas-starter)
