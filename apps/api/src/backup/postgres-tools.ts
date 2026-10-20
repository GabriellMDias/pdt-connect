export function postgresEnvironment(databaseUrl: string): NodeJS.ProcessEnv {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error("URL PostgreSQL inválida.");
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.username ||
    url.pathname.length < 2
  )
    throw new Error("URL PostgreSQL inválida.");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  };
  for (const [option, variable] of Object.entries({
    sslmode: "PGSSLMODE",
    sslcert: "PGSSLCERT",
    sslkey: "PGSSLKEY",
    sslrootcert: "PGSSLROOTCERT",
    sslcrl: "PGSSLCRL",
    connect_timeout: "PGCONNECT_TIMEOUT",
    options: "PGOPTIONS",
  })) {
    if (url.searchParams.has(option))
      env[variable] = url.searchParams.get(option)!;
  }
  return env;
}
