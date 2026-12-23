import Link from 'next/link';
import {signOut} from '@/lib/auth-actions';
import {requireUser} from '@/lib/session';

export default async function DeskLayout({children}: {children: React.ReactNode}) {
  const user = await requireUser();
  return (
    <>
      <header className="masthead">
        <Link href="/" className="brand">Gujarati Study Point <span>Editorial desk</span></Link>
        <div className="account"><Link href="/taxonomy">Categories and tags</Link><Link href="/quizzes">Quiz desk</Link><span>{user.email} · {user.role.toLowerCase()}</span>
          <form action={signOut}><button type="submit" className="secondary">Sign out</button></form>
        </div>
      </header>
      <main className="desk">{children}</main>
    </>
  );
}
