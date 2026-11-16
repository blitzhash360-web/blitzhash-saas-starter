import { NextResponse, type NextRequest } from 'next/server';
import { getStripe } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyStripeEvent, handleStripeEvent, supabaseBillingDb } from '@/lib/billing.js';

// Stripe calls this. Plans change ONLY here, after the signature is verified.
export async function POST(request: NextRequest) {
  const raw = await request.text(); // raw body: required for signature checks
  let event;
  try {
    event = verifyStripeEvent(getStripe(), raw, request.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET ?? '');
  } catch {
    return new NextResponse('Invalid signature', { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event, supabaseBillingDb(createAdminClient()));
    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    console.error('stripe webhook failed', event.id, event.type, err instanceof Error ? err.message : err);
    return new NextResponse('Webhook handler failed', { status: 500 }); // Stripe retries
  }
}
