import { NextResponse, type NextRequest } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/stripe';
import { requireEnv } from '@/lib/env.js';
import { isSameOrigin } from '@/lib/same-origin';

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse('Forbidden', { status: 403 });
  const { user } = await getUser();
  if (!user) return NextResponse.redirect(new URL('/login?next=/dashboard', request.url), { status: 303 });

  const site = requireEnv('NEXT_PUBLIC_SITE_URL');
  const { data: existing } = await createAdminClient()
    .from('customers').select('stripe_customer_id').eq('user_id', user.id).maybeSingle();

  // The price comes from the server env, never from the browser, so nobody can pick a $0 price.
  const session = await getStripe().checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: requireEnv('STRIPE_PRICE_ID'), quantity: 1 }],
    client_reference_id: user.id,
    ...(existing ? { customer: existing.stripe_customer_id } : { customer_email: user.email }),
    subscription_data: { metadata: { user_id: user.id } },
    success_url: `${site}/dashboard?checkout=success`,
    cancel_url: `${site}/dashboard`,
  });
  return NextResponse.redirect(session.url!, { status: 303 });
}
