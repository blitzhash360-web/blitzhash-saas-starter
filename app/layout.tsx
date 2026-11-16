import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Your SaaS',
  description: 'Built on the BlitzHash SaaS Starter (Next.js + Supabase + Stripe).',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>
          <nav>
            <Link href="/"><strong>Your SaaS</strong></Link>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/admin">Admin</Link>
          </nav>
          {children}
        </main>
      </body>
    </html>
  );
}
