import process from 'node:process';
import {AdminRole, createDatabase, hashPassword, normalizeEmail} from '@gsp/database';

const [inputEmail, role = 'AUTHOR'] = process.argv.slice(2);
const email = normalizeEmail(inputEmail ?? '');
const password = process.env.GSP_EDITOR_PASSWORD;
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl || !password || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !Object.values(AdminRole).includes(role)) {
  console.error('Provide DATABASE_URL, GSP_EDITOR_PASSWORD, an email address and a valid role.');
  process.exit(1);
}

const db = createDatabase(databaseUrl);
try {
  const passwordHash = await hashPassword(password);
  await db.adminUser.create({data: {email, passwordHash, role}});
  console.log(`Created ${role.toLowerCase()} account.`);
} catch (error) {
  console.error(error?.code === 'P2002' ? 'An account with that email already exists.' :
    'Account creation failed. Check the database, migrations and password requirements.');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
