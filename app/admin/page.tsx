import { notFound, redirect } from 'next/navigation';
import { getUser } from '@/lib/supabase/server';
import { setRole } from './actions';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login?next=/admin');
  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (me?.role !== 'admin') notFound(); // don't reveal that the page exists

  // RLS lets admins read every profile (see is_admin() in the migration).
  const { data: people } = await supabase.from('profiles').select('id, email, role, created_at').order('created_at');
  return (
    <>
      <h1>Admin</h1>
      <div className="card">
        <table>
          <thead><tr><th>Email</th><th>Role</th><th /></tr></thead>
          <tbody>
            {people?.map((p) => (
              <tr key={p.id}>
                <td>{p.email}</td>
                <td>{p.role}</td>
                <td>
                  {p.id !== user.id && (
                    <form action={setRole}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="role" value={p.role === 'admin' ? 'member' : 'admin'} />
                      <button className="secondary">{p.role === 'admin' ? 'Make member' : 'Make admin'}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
