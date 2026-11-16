'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

function safeNext(value: FormDataEntryValue | null) {
  const next = String(value ?? '/dashboard');
  // Only allow same-site paths, so the login page can't be used as an open redirect.
  return next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
  });
  if (error) redirect(`/login?error=${encodeURIComponent('Wrong email or password')}`);
  redirect(safeNext(formData.get('next')));
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const password = String(formData.get('password') ?? '');
  if (password.length < 10) redirect(`/login?error=${encodeURIComponent('Use at least 10 characters')}`);
  const { error } = await supabase.auth.signUp({
    email: String(formData.get('email') ?? ''),
    password,
    options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback` },
  });
  // Same message either way, so the form can't be used to find out who has an account.
  if (error && error.status !== 422) redirect(`/login?error=${encodeURIComponent('Could not sign up. Try again.')}`);
  redirect('/login?message=' + encodeURIComponent('Check your email to confirm your account.'));
}
