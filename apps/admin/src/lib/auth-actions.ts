'use server';

import {normalizeEmail, verifyPassword} from '@gsp/database';
import {redirect} from 'next/navigation';
import {database} from './database';
import {beginLogin} from './login-limit';
import {endSession, startSession} from './session';

export async function signIn(form: FormData) {
  const input = form.get('email');
  const password = form.get('password');
  if (typeof input !== 'string' || typeof password !== 'string' || input.length > 254 ||
      !password || Buffer.byteLength(password) > 256) redirect('/login?error=credentials');
  const email = normalizeEmail(input);
  const finish = beginLogin(email);
  if (!finish) redirect('/login?error=limit');

  let success = false;
  try {
    const user = await database().adminUser.findUnique({
      where: {email}, select: {id: true, active: true, passwordHash: true}
    });
    if (await verifyPassword(password, user?.passwordHash) && user?.active) {
      await startSession(user.id);
      success = true;
    }
  } finally {
    finish(success);
  }
  redirect(success ? '/' : '/login?error=credentials');
}

export async function signOut() {
  await endSession();
  redirect('/login');
}
