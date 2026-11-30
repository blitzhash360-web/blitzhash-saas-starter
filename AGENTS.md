# AGENTS.md — BlitzHash SaaS Starter

Read by Cursor, Claude Code, Codex, Windsurf, Copilot and any AGENTS.md tool. Lovable and Bolt users: paste this into your project instructions.

**Which case are you in?**

- **You were given this repo's link and asked to start / set up a SaaS from it** → follow [First-time setup](#first-time-setup), every step, in order. Then keep the [Rules for working in this codebase](#rules-for-working-in-this-codebase).
- **You are changing code in a project made from this starter (or in this repo)** → follow [Rules for working in this codebase](#rules-for-working-in-this-codebase).

---

## First-time setup

**Do not stop after copying the code or `npm install`.** The job is done when the security tests pass, env vars are configured by the user (never pasted into chat), the database migration is applied, the app builds and runs, sign-up works, and a test-mode Stripe checkout changes the plan through the verified webhook. Finish every step and the [Definition of done](#definition-of-done). Steps that need the user's accounts are marked **(user)**: give exact instructions and wait for them.

Stack: Next.js 16 (App Router), Supabase (Auth + Postgres with RLS), Stripe (Checkout, Customer Portal, webhooks). Node.js 22+.

### Step 0 — Ground rules

1. Never ask the user to paste keys into chat. They put values into `.env.local` (git-ignored) themselves; you only reference variable names.
2. Do not change the security design while setting up: RLS on every table, roles changed only via `app/admin/actions.ts`, plans changed only in the verified webhook. See the rules below.
3. Use Stripe **test mode** until the user explicitly says they are launching.

### Step 1 — Get the code

New project (no git history from the starter):

```bash
npx -y degit blitzhash360-web/blitzhash-saas-starter my-saas && cd my-saas
git init && git add -A && git commit -m "Start from blitzhash-saas-starter"
```

(Or GitHub "Use this template". If the user already has a folder with this code, skip.)

### Step 2 — Install and prove the security tests

```bash
node -v            # must be 22+
npm ci             # or npm install if there is no lockfile
npm test           # RLS, webhook and env tests run locally on PGlite; no accounts needed
npm run build      # expect a successful Next.js build
```

Expected: all tests pass, build succeeds. If not, stop and fix that before going further (do not weaken tests).

### Step 3 — Environment **(user)**

```bash
cp .env.example .env.local
```

Ask the user to fill `.env.local` (7 variables): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000` locally), and server-only `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`. Where each value comes from is in Steps 4–5. Then:

```bash
npm run check-env      # names which variables are missing or misplaced; never prints values
```

### Step 4 — Supabase **(user, with your exact instructions)**

1. Create a Supabase project. Copy Project URL and anon/publishable key → `NEXT_PUBLIC_SUPABASE_*`; service role/secret key → `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply the schema: SQL editor → run `supabase/migrations/20261116000000_init.sql`, or with the Supabase CLI: `supabase link --project-ref <ref> && supabase db push`.
3. Authentication → URL Configuration: add `http://localhost:3000/auth/callback` (and later the production `/auth/callback`).

### Step 5 — Stripe (test mode) **(user, with your exact instructions)**

1. Create a product with a recurring price; copy `price_...` → `STRIPE_PRICE_ID`. Copy the test secret key → `STRIPE_SECRET_KEY`. Turn on the Customer Portal.
2. Local webhooks: `stripe listen --forward-to localhost:3000/api/stripe/webhook`; copy the printed `whsec_...` → `STRIPE_WEBHOOK_SECRET`. Keep it running while testing.

### Step 6 — Run and verify end to end

```bash
npm run check-env && npm run dev
```

1. Open `http://localhost:3000`, sign up, confirm the dashboard loads.
2. Click **Upgrade to Pro**, pay with test card `4242 4242 4242 4242` (any future date/CVC). The `stripe listen` terminal shows `checkout.session.completed` → 200, and the dashboard plan changes to Pro.
3. First admin **(user)**: in the Supabase SQL editor, `update public.profiles set role = 'admin' where email = '<their email>';` then reload and open the admin page.

### Step 7 — Deploy (when the user asks)

Docker anywhere: `docker build -t my-saas . && docker run -p 3000:3000 --env-file .env.local my-saas`. Railway (`railway.json`) and Render (`render.yaml`) configs are included; other hosts that run Next.js work too. On the host: set the 7 variables, `NEXT_PUBLIC_SITE_URL` to the real `https://` domain, add the production Supabase auth callback, and a Stripe webhook endpoint `https://DOMAIN/api/stripe/webhook` with `checkout.session.completed`, `customer.subscription.created`, `.updated`, `.deleted`. Live Stripe keys only at launch.

### Definition of done

- [ ] `npm test` and `npm run build` pass
- [ ] `.env.local` filled by the user; `npm run check-env` passes; no key in chat or git
- [ ] Migration applied; auth callback URL set
- [ ] Sign-up works; test checkout upgrades the plan via the webhook (200 in `stripe listen`)
- [ ] First admin set; user told how to deploy and what the production checklist in README covers

### Troubleshooting

| Symptom | Fix |
|---|---|
| `check-env` fails | It names the variable; fix it in `.env.local` (secrets must not have `NEXT_PUBLIC_`). |
| Plan does not change after paying | `stripe listen` not running or `STRIPE_WEBHOOK_SECRET` from a different session; restart it and update the secret. |
| Sign-up email link fails | Auth callback URL not added in Supabase. |
| RLS errors on new tables | Expected until you add policies; see the rules below. |

---

## Rules for working in this codebase

### Database (Supabase)
- Every new table in `public` MUST `enable row level security` in the same migration. `npm test` fails otherwise.
- Write policies with `(select auth.uid())`, never bare `auth.uid()`.
- Add a test in `test/rls.test.mjs` for every new table: the owner can read it, another user cannot, `anon` cannot.
- Never add an UPDATE grant on `profiles.role`. Role changes go through `app/admin/actions.ts` (checks the caller is an admin, then uses the service role).
- Change the schema only with a new file in `supabase/migrations/`. Never edit an old migration that already ran.

### Payments (Stripe)
- Plans change ONLY in `app/api/stripe/webhook/route.ts`, after `verifyStripeEvent`. Never mark a user as paid from the browser, a success URL or a client-side callback.
- The price id comes from `STRIPE_PRICE_ID` on the server. Never accept a price or amount from the request.
- Gate paid features on the server with `hasActivePlan()`.

### Secrets
- `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are server-only. Never prefix them with `NEXT_PUBLIC_`, never import `lib/supabase/admin.ts` from a `'use client'` file.
- Run `npm run check-env` after changing env vars.

### Before you finish
- Run `npm test` and `npm run build`. Both must pass.
