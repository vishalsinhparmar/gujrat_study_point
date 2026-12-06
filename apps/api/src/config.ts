export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl || !/^postgres(?:ql)?:\/\/[^\s]+$/.test(databaseUrl) || !URL.canParse(databaseUrl)) {
    throw new Error('Set DATABASE_URL to a PostgreSQL connection string.');
  }
  const port = Number(env.API_PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer from 1 to 65535.');
  }
  return {databaseUrl, port, host: env.API_HOST ?? '127.0.0.1', docs: env.API_DOCS === 'true'};
}
