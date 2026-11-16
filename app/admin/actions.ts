'use server';
import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function setRole(formData: FormData) {
  // 1. Check who is calling, with their own (RLS-bound) session.
  const { supabase, user } = await getUser();
  if (!user) throw new Error('Not signed in');
  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (me?.role !== 'admin') throw new Error('Admins only');

  const id = String(formData.get('id') ?? '');
  const role = String(formData.get('role') ?? '');
  if (!['member', 'admin'].includes(role)) throw new Error('Invalid role');
  if (id === user.id) throw new Error('You cannot change your own role');

  // 2. Only then use the service role for the privileged write.
  const { error } = await createAdminClient().from('profiles').update({ role }).eq('id', id);
  if (error) throw error;
  revalidatePath('/admin');
}
