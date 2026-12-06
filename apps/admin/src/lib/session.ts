import {createHash, randomBytes} from 'node:crypto';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {database} from './database';

const secure = process.env.NODE_ENV === 'production';
const sessionCookie = secure ? '__Host-gsp-editor' : 'gsp-editor';
const cookieOptions = {httpOnly: true, secure, sameSite: 'strict', path: '/'} as const;
const maxAge = 8 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function currentUser() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !tokenPattern.test(token)) return null;
  const session = await database().adminSession.findUnique({
    where: {tokenHash: digest(token)},
    select: {expiresAt: true, user: {select: {id: true, email: true, role: true, active: true}}}
  });
  return session && session.expiresAt > new Date() && session.user.active ? session.user : null;
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return user;
}

export async function startSession(userId: string) {
  const now = new Date();
  const token = randomBytes(32).toString('base64url');
  const jar = await cookies();
  const previous = jar.get(sessionCookie)?.value;
  await database().$transaction([
    database().adminSession.deleteMany({
      where: {userId, OR: [{expiresAt: {lte: now}}, ...(previous && tokenPattern.test(previous) ? [{tokenHash: digest(previous)}] : [])]}
    }),
    database().adminSession.create({
      data: {tokenHash: digest(token), userId, expiresAt: new Date(now.getTime() + maxAge * 1000)}
    })
  ]);
  jar.set(sessionCookie, token, {...cookieOptions, maxAge});
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token && tokenPattern.test(token)) {
    await database().adminSession.deleteMany({where: {tokenHash: digest(token)}});
  }
  jar.set(sessionCookie, '', {...cookieOptions, maxAge: 0});
}
