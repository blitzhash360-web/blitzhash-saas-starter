// Stripe webhook logic, kept framework-free so it can be unit tested.
// The route handler (app/api/stripe/webhook/route.ts) verifies the signature
// first, then calls handleStripeEvent with a small database adapter.

export const HANDLED_EVENTS = new Set([
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]);

/**
 * Verify the Stripe-Signature header against the RAW request body.
 * Throws if the signature is missing, wrong or too old.
 * @param {import('stripe').Stripe} stripe
 * @param {string} rawBody
 * @param {string | null} signature
 * @param {string} secret
 */
export function verifyStripeEvent(stripe, rawBody, signature, secret) {
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not set');
  if (!signature) throw new Error('Missing Stripe-Signature header');
  // Default tolerance is 300 seconds, which blocks replayed old events.
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}

/** Map a Stripe subscription object to a row for public.subscriptions. */
export function toSubscriptionRow(sub, userId) {
  const item = sub.items?.data?.[0];
  // Newer Stripe API versions moved current_period_end onto the item.
  const periodEnd = item?.current_period_end ?? sub.current_period_end ?? null;
  return {
    id: sub.id,
    user_id: userId,
    status: sub.status,
    price_id: item?.price?.id ?? null,
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    updated_at: new Date().toISOString(),
  };
}

const customerId = (c) => (typeof c === 'string' ? c : c?.id ?? null);

/**
 * @typedef {object} BillingDb
 * @property {(id: string, type: string) => Promise<boolean>} recordEvent  true if new, false if already seen
 * @property {(id: string) => Promise<void>} forgetEvent  undo recordEvent when processing fails so Stripe's retry runs
 * @property {(userId: string, stripeCustomerId: string) => Promise<void>} linkCustomer
 * @property {(stripeCustomerId: string) => Promise<string | null>} userIdForCustomer
 * @property {(row: object) => Promise<void>} upsertSubscription
 */

/**
 * Apply one verified Stripe event. Idempotent: replays of the same event id are skipped.
 * @param {{ id: string, type: string, data: { object: any } }} event
 * @param {BillingDb} db
 * @returns {Promise<{ status: 'processed' | 'duplicate' | 'ignored', detail?: string }>}
 */
export async function handleStripeEvent(event, db) {
  if (!HANDLED_EVENTS.has(event.type)) return { status: 'ignored', detail: event.type };
  const isNew = await db.recordEvent(event.id, event.type);
  if (!isNew) return { status: 'duplicate', detail: event.id };

  try {
    const obj = event.data.object;
    if (event.type === 'checkout.session.completed') {
      const userId = obj.client_reference_id || obj.metadata?.user_id;
      const cus = customerId(obj.customer);
      if (!userId || !cus) throw new Error('checkout session is missing client_reference_id or customer');
      await db.linkCustomer(userId, cus);
      return { status: 'processed', detail: 'customer linked' };
    }

    // customer.subscription.*
    const cus = customerId(obj.customer);
    const userId = obj.metadata?.user_id || (cus ? await db.userIdForCustomer(cus) : null);
    if (!userId) throw new Error(`no user found for customer ${cus}`);
    if (cus) await db.linkCustomer(userId, cus);
    await db.upsertSubscription(toSubscriptionRow(obj, userId));
    return { status: 'processed', detail: `subscription ${obj.status}` };
  } catch (err) {
    await db.forgetEvent(event.id);
    throw err;
  }
}

/** Is this subscription status one that should unlock paid features? */
export function hasActivePlan(subscriptions = []) {
  return subscriptions.some((s) => s.status === 'active' || s.status === 'trialing');
}

/** BillingDb backed by a Supabase client that uses the SERVICE ROLE key (server only). */
export function supabaseBillingDb(admin) {
  return {
    async recordEvent(id, type) {
      const { error } = await admin.from('stripe_events').insert({ id, type });
      if (!error) return true;
      if (error.code === '23505') return false; // unique violation: already processed
      throw error;
    },
    async forgetEvent(id) {
      await admin.from('stripe_events').delete().eq('id', id);
    },
    async linkCustomer(userId, stripeCustomerId) {
      const { error } = await admin
        .from('customers')
        .upsert({ user_id: userId, stripe_customer_id: stripeCustomerId }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    async userIdForCustomer(stripeCustomerId) {
      const { data, error } = await admin
        .from('customers')
        .select('user_id')
        .eq('stripe_customer_id', stripeCustomerId)
        .maybeSingle();
      if (error) throw error;
      return data?.user_id ?? null;
    },
    async upsertSubscription(row) {
      const { error } = await admin.from('subscriptions').upsert(row, { onConflict: 'id' });
      if (error) throw error;
    },
  };
}
