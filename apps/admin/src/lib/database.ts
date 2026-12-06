import {createDatabase, type PrismaClient} from '@gsp/database';

const local = globalThis as typeof globalThis & {gspAdminDatabase?: PrismaClient};

export function database() {
  if (!local.gspAdminDatabase) {
    const url = process.env.DATABASE_URL;
    if (!url || !/^postgres(?:ql)?:\/\/[^\s]+$/.test(url) || !URL.canParse(url)) {
      throw new Error('Set DATABASE_URL for the admin application.');
    }
    local.gspAdminDatabase = createDatabase(url);
  }
  return local.gspAdminDatabase;
}
