import {redirect} from 'next/navigation';
import {signIn} from '@/lib/auth-actions';
import {currentUser} from '@/lib/session';

export default async function Login({searchParams}: {searchParams: Promise<{error?: string}>}) {
  if (await currentUser()) redirect('/');
  const {error} = await searchParams;
  return (
    <main className="sign-in">
      <p className="brand" lang="gu">ગુજરાતી સ્ટડી પોઇન્ટ</p>
      <h1>Editorial desk sign-in</h1>
      {error && <p role="alert" className="notice error">{error === 'limit'
        ? 'Too many attempts. Try again later.'
        : 'The email address or password is incorrect.'}</p>}
      <form action={signIn} className="stack">
        <label>Email address<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label>
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
