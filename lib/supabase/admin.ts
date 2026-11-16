import { createClient } from '@supabase/supabase-js';
import { requireEnv } from '@/lib/env.js';

/**
 * SERVICE ROLE client: bypasses RLS. Server-only. Use it for Stripe webhooks
 * and admin actions AFTER you have checked who is calling. Never import this
 * from a 'use client' file.
 */
export function createAdminClient() {
  if (typeof window !== 'undefined') throw new Error('createAdminClient must never run in the browser');
  return createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
