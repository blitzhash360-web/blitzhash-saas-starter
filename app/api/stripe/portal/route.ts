import { NextResponse, type NextRequest } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/stripe';
import { requireEnv } from '@/lib/env.js';
import { isSameOrigin } from '@/lib/same-origin';

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse('Forbidden', { status: 403 });
  const { user } = await getUser();
  if (!user) return NextResponse.redirect(new URL('/login', request.url), { status: 303 });

  const { data } = await createAdminClient()
    .from('customers').select('stripe_customer_id').eq('user_id', user.id).maybeSingle();
  if (!data) return NextResponse.redirect(new URL('/dashboard', request.url), { status: 303 });

  const portal = await getStripe().billingPortal.sessions.create({
    customer: data.stripe_customer_id,
    return_url: `${requireEnv('NEXT_PUBLIC_SITE_URL')}/dashboard`,
  });
  return NextResponse.redirect(portal.url, { status: 303 });
}
