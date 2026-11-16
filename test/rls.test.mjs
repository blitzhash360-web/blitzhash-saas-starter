// Runs the real migration in an in-process Postgres (PGlite) and attacks it
// the way a logged-in user with your public anon key could.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('..', import.meta.url).pathname;
const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';
const ADMIN = '33333333-3333-3333-3333-333333333333';
let db;

async function as(role, sub, sql, params = []) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [sub ?? '']);
  await db.exec(`set role ${role}`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

before(async () => {
  db = new PGlite();
  await db.exec(readFileSync(join(root, 'test/supabase-stub.sql'), 'utf8'));
  const dir = join(root, 'supabase/migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  // Signing up creates profiles via the trigger.
  await db.exec(`insert into auth.users (id, email) values
    ('${ALICE}', 'alice@example.com'), ('${BOB}', 'bob@example.com'), ('${ADMIN}', 'admin@example.com')`);
  await db.exec(`update public.profiles set role = 'admin' where id = '${ADMIN}'`);
  await db.exec(`insert into public.subscriptions (id, user_id, status) values
    ('sub_alice', '${ALICE}', 'active'), ('sub_bob', '${BOB}', 'active')`);
  await db.exec(`insert into public.customers (user_id, stripe_customer_id) values ('${ALICE}', 'cus_alice')`);
});

test('every table in public has RLS enabled', async () => {
  const { rows } = await db.query(`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  assert.deepEqual(rows, [], `tables without RLS: ${rows.map((r) => r.relname).join(', ')}`);
});

test('signup trigger created a profile with the member role', async () => {
  const { rows } = await db.query(`select role from public.profiles where id = $1`, [ALICE]);
  assert.equal(rows[0].role, 'member');
});

test('a user sees only their own profile', async () => {
  const { rows } = await as('authenticated', ALICE, 'select id from public.profiles');
  assert.deepEqual(rows.map((r) => r.id), [ALICE]);
});

test('anon (logged-out visitor with your public key) cannot read profiles', async () => {
  await assert.rejects(as('anon', null, 'select * from public.profiles'), /permission denied/);
});

test('a user cannot make themselves admin', async () => {
  await assert.rejects(
    as('authenticated', ALICE, `update public.profiles set role = 'admin' where id = $1`, [ALICE]),
    /permission denied/,
  );
});

test('the role trigger still blocks escalation if column grants get loosened later', async () => {
  await db.exec('grant update on public.profiles to authenticated');
  try {
    await assert.rejects(
      as('authenticated', ALICE, `update public.profiles set role = 'admin' where id = $1`, [ALICE]),
      /only the server can change roles/,
    );
  } finally {
    await db.exec('revoke update on public.profiles from authenticated');
    await db.exec('grant update (full_name) on public.profiles to authenticated');
  }
});

test('a user can update their own name but not someone else\'s', async () => {
  await as('authenticated', ALICE, `update public.profiles set full_name = 'Alice' where id = $1`, [ALICE]);
  const r = await as('authenticated', ALICE, `update public.profiles set full_name = 'pwned' where id = $1`, [BOB]);
  assert.equal(r.affectedRows ?? 0, 0);
  const { rows } = await db.query('select full_name from public.profiles where id = $1', [BOB]);
  assert.equal(rows[0].full_name, null);
});

test('a user sees only their own subscription', async () => {
  const { rows } = await as('authenticated', BOB, 'select id from public.subscriptions');
  assert.deepEqual(rows.map((r) => r.id), ['sub_bob']);
});

test('a user cannot give themselves a paid plan', async () => {
  await assert.rejects(
    as('authenticated', ALICE, `insert into public.subscriptions (id, user_id, status) values ('sub_fake', $1, 'active')`, [ALICE]),
    /permission denied/,
  );
  await assert.rejects(
    as('authenticated', BOB, `update public.subscriptions set status = 'active' where id = 'sub_bob'`),
    /permission denied/,
  );
});

test('customers and stripe_events are server-only', async () => {
  await assert.rejects(as('authenticated', ALICE, 'select * from public.customers'), /permission denied/);
  await assert.rejects(as('authenticated', ALICE, 'select * from public.stripe_events'), /permission denied/);
});

test('admins can read every profile and subscription', async () => {
  const p = await as('authenticated', ADMIN, 'select id from public.profiles');
  assert.equal(p.rows.length, 3);
  const s = await as('authenticated', ADMIN, 'select id from public.subscriptions');
  assert.equal(s.rows.length, 2);
});

test('service_role (your server, from webhooks) can write billing rows', async () => {
  await as('service_role', null, `insert into public.stripe_events (id, type) values ('evt_1', 'test')`);
  const { rows } = await as('service_role', null, 'select count(*)::int as n from public.stripe_events');
  assert.equal(rows[0].n, 1);
});
