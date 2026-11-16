import { test } from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { verifyStripeEvent, handleStripeEvent, toSubscriptionRow, hasActivePlan } from '../lib/billing.js';

const stripe = new Stripe('sk_test_fake_key_for_tests');
const SECRET = 'whsec_test_secret';
const USER = '11111111-1111-1111-1111-111111111111';

function memoryDb() {
  const events = new Set();
  const customers = new Map();
  const subs = new Map();
  return {
    events, customers, subs,
    async recordEvent(id) { if (events.has(id)) return false; events.add(id); return true; },
    async forgetEvent(id) { events.delete(id); },
    async linkCustomer(u, c) { customers.set(c, u); },
    async userIdForCustomer(c) { return customers.get(c) ?? null; },
    async upsertSubscription(row) { subs.set(row.id, row); },
  };
}

const sign = (payload, secret = SECRET, timestamp) =>
  stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp });

test('accepts a correctly signed event', () => {
  const payload = JSON.stringify({ id: 'evt_1', type: 'customer.subscription.updated', data: { object: {} } });
  const event = verifyStripeEvent(stripe, payload, sign(payload), SECRET);
  assert.equal(event.id, 'evt_1');
});

test('rejects a forged signature', () => {
  const payload = JSON.stringify({ id: 'evt_2', type: 'checkout.session.completed', data: { object: {} } });
  assert.throws(() => verifyStripeEvent(stripe, payload, sign(payload, 'whsec_attacker'), SECRET));
});

test('rejects a body that was changed after signing', () => {
  const payload = JSON.stringify({ id: 'evt_3', type: 'x', data: { object: { amount: 100 } } });
  const header = sign(payload);
  assert.throws(() => verifyStripeEvent(stripe, payload.replace('100', '1'), header, SECRET));
});

test('rejects a replayed event older than 5 minutes', () => {
  const payload = JSON.stringify({ id: 'evt_4', type: 'x', data: { object: {} } });
  const old = Math.floor(Date.now() / 1000) - 600;
  assert.throws(() => verifyStripeEvent(stripe, payload, sign(payload, SECRET, old), SECRET));
});

test('rejects a missing header or missing secret', () => {
  assert.throws(() => verifyStripeEvent(stripe, '{}', null, SECRET), /Missing Stripe-Signature/);
  assert.throws(() => verifyStripeEvent(stripe, '{}', 't=1,v1=x', ''), /STRIPE_WEBHOOK_SECRET/);
});

test('checkout completed links the Stripe customer to the user', async () => {
  const db = memoryDb();
  const r = await handleStripeEvent(
    { id: 'evt_c1', type: 'checkout.session.completed', data: { object: { client_reference_id: USER, customer: 'cus_1' } } },
    db,
  );
  assert.equal(r.status, 'processed');
  assert.equal(db.customers.get('cus_1'), USER);
});

const subEvent = (id, status, extra = {}) => ({
  id,
  type: 'customer.subscription.updated',
  data: {
    object: {
      id: 'sub_1', customer: 'cus_1', status, cancel_at_period_end: false, metadata: {},
      items: { data: [{ price: { id: 'price_pro' }, current_period_end: 1893456000 }] },
      ...extra,
    },
  },
});

test('subscription events upsert the plan for the right user', async () => {
  const db = memoryDb();
  await db.linkCustomer(USER, 'cus_1');
  await handleStripeEvent(subEvent('evt_s1', 'active'), db);
  const row = db.subs.get('sub_1');
  assert.equal(row.user_id, USER);
  assert.equal(row.status, 'active');
  assert.equal(row.price_id, 'price_pro');
  assert.equal(row.current_period_end, '2030-01-01T00:00:00.000Z');
});

test('the same event delivered twice is applied once', async () => {
  const db = memoryDb();
  await db.linkCustomer(USER, 'cus_1');
  assert.equal((await handleStripeEvent(subEvent('evt_dup', 'active'), db)).status, 'processed');
  db.subs.clear();
  assert.equal((await handleStripeEvent(subEvent('evt_dup', 'active'), db)).status, 'duplicate');
  assert.equal(db.subs.size, 0);
});

test('a failed event is forgotten so Stripe can retry it', async () => {
  const db = memoryDb(); // no customer linked and no metadata -> cannot find user
  await assert.rejects(handleStripeEvent(subEvent('evt_fail', 'active'), db), /no user found/);
  assert.equal(db.events.has('evt_fail'), false);
});

test('events we do not handle are ignored, not recorded', async () => {
  const db = memoryDb();
  const r = await handleStripeEvent({ id: 'evt_i', type: 'invoice.created', data: { object: {} } }, db);
  assert.equal(r.status, 'ignored');
  assert.equal(db.events.size, 0);
});

test('older API shape with current_period_end on the subscription still works', () => {
  const row = toSubscriptionRow({ id: 's', status: 'trialing', current_period_end: 1893456000, items: { data: [{}] } }, USER);
  assert.equal(row.current_period_end, '2030-01-01T00:00:00.000Z');
});

test('only active or trialing plans unlock paid features', () => {
  assert.equal(hasActivePlan([{ status: 'past_due' }, { status: 'canceled' }]), false);
  assert.equal(hasActivePlan([{ status: 'trialing' }]), true);
  assert.equal(hasActivePlan([]), false);
});
