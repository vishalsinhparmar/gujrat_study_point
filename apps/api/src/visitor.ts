import {timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {ForbiddenException} from '@nestjs/common';

export function verifyVisitor(secret: string | undefined, visitor?: string) {
  const expected = process.env.GSP_INTERACTION_SECRET;
  if (!expected || expected.length < 32 || typeof secret !== 'string') throw new ForbiddenException();
  const supplied = Buffer.from(secret);
  const known = Buffer.from(expected);
  if (known.length !== supplied.length || !timingSafeEqual(known, supplied)) throw new ForbiddenException();
  if (visitor !== undefined && !/^[a-f0-9]{64}$/.test(visitor)) throw new ForbiddenException();
  return visitor;
}

export function requireVisitor(secret: string | undefined, visitor: string | undefined) {
  if (!visitor || !verifyVisitor(secret, visitor)) throw new ForbiddenException();
  return visitor;
}
