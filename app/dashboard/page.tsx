import { redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { hasActivePlan } from '@/lib/billing.js';

export const dynamic = 'force-dynamic';

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login?next=/dashboard');
  const { checkout } = await searchParams;

  // These queries run as the user: RLS returns only their own rows.
  const [{ data: profile }, { data: subs }] = await Promise.all([
    supabase.from('profiles').select('email, full_name, role').eq('id', user.id).single(),
    supabase.from('subscriptions').select('status, price_id, current_period_end, cancel_at_period_end'),
  ]);
  const paid = hasActivePlan(subs ?? []);
  const sub = subs?.[0];

  return (
    <>
      <h1>Dashboard</h1>
      {checkout === 'success' && <p>Payment received. Your plan updates as soon as Stripe confirms it (usually a few seconds).</p>}
      <div className="card">
        <p><strong>{profile?.email}</strong> <span className="muted">· {profile?.role}</span></p>
        <p>Plan: <strong>{paid ? 'Pro' : 'Free'}</strong>
          {sub?.current_period_end && <span className="muted"> · renews {new Date(sub.current_period_end).toLocaleDateString()}</span>}
          {sub?.cancel_at_period_end && <span className="muted"> · cancels at period end</span>}
        </p>
        {paid ? (
          <form action="/api/stripe/portal" method="post"><button>Manage billing</button></form>
        ) : (
          <form action="/api/stripe/checkout" method="post"><button>Upgrade to Pro</button></form>
        )}
      </div>
      {paid && <div className="card"><h2>Pro feature</h2><p className="muted">Gate paid features on the server with hasActivePlan(), never only in the UI.</p></div>}
      <form action="/auth/signout" method="post"><button className="secondary">Sign out</button></form>
    </>
  );
}
