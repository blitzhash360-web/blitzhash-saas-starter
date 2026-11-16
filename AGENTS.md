# Rules for AI coding tools working in this repo

Read by Cursor, Claude Code, Codex, Windsurf, Copilot and any AGENTS.md tool. Lovable and Bolt users: paste this into your project instructions.

## Database (Supabase)
- Every new table in `public` MUST `enable row level security` in the same migration. `npm test` fails otherwise.
- Write policies with `(select auth.uid())`, never bare `auth.uid()`.
- Add a test in `test/rls.test.mjs` for every new table: the owner can read it, another user cannot, `anon` cannot.
- Never add an UPDATE grant on `profiles.role`. Role changes go through `app/admin/actions.ts` (checks the caller is an admin, then uses the service role).
- Change the schema only with a new file in `supabase/migrations/`. Never edit an old migration that already ran.

## Payments (Stripe)
- Plans change ONLY in `app/api/stripe/webhook/route.ts`, after `verifyStripeEvent`. Never mark a user as paid from the browser, a success URL or a client-side callback.
- The price id comes from `STRIPE_PRICE_ID` on the server. Never accept a price or amount from the request.
- Gate paid features on the server with `hasActivePlan()`.

## Secrets
- `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are server-only. Never prefix them with `NEXT_PUBLIC_`, never import `lib/supabase/admin.ts` from a `'use client'` file.
- Run `npm run check-env` after changing env vars.

## Before you finish
- Run `npm test` and `npm run build`. Both must pass.
