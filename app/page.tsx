import Link from 'next/link';

export default function Home() {
  return (
    <>
      <h1>Ship your SaaS on a safe base</h1>
      <p className="muted">Sign up, pay with Stripe, and see your plan. Every table is locked down with Row Level Security.</p>
      <p><Link className="btn" href="/login">Get started</Link></p>
    </>
  );
}
