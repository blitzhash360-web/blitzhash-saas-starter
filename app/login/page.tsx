import { signIn, signUp } from './actions';

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { error, message, next } = await searchParams;
  return (
    <div className="card">
      <h1>Sign in</h1>
      {error && <p className="error">{error}</p>}
      {message && <p>{message}</p>}
      <form>
        <input type="hidden" name="next" value={next ?? '/dashboard'} />
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" minLength={10} required /></label>
        <button formAction={signIn}>Sign in</button>{' '}
        <button className="secondary" formAction={signUp}>Create account</button>
      </form>
    </div>
  );
}
