import { isAbsolute } from "node:path";
import { Client } from "pg";
import { auditAndroidReleases, ReleaseRecord } from "./android-release-audit";

async function readReleases(connectionString: string) {
  const url = new URL(connectionString);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    !url.username ||
    url.pathname.length <= 1
  )
    throw new Error("Conexão de diagnóstico incompleta.");

  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
  });
  try {
    await client.connect();
    await client.query("BEGIN READ ONLY");
    const { rows } = await client.query<ReleaseRecord>(`
      SELECT id, product, "storagePath", "fileSizeBytes"::text, sha256
      FROM public."MobileAppRelease"
      WHERE platform = 'ANDROID'
      ORDER BY id
    `);
    await client.query("COMMIT");
    return rows;
  } finally {
    await client.end();
  }
}

async function main() {
  const [option, uploads, ...extra] = process.argv.slice(2);
  const url = process.env.RELEASE_AUDIT_DATABASE_URL;
  if (
    option !== "--uploads" ||
    !uploads ||
    !isAbsolute(uploads) ||
    extra.length ||
    !url
  ) {
    console.error(
      "Defina RELEASE_AUDIT_DATABASE_URL e informe --uploads com o caminho absoluto da pasta de uploads.",
    );
    return 1;
  }

  // Encerre a conexão antes da leitura dos APKs, que pode ser demorada.
  const rows = await readReleases(url);
  const report = await auditAndroidReleases(uploads, rows);
  console.log(JSON.stringify(report));
  return Object.values(report).some(
    (channel) =>
      channel.issues.length || channel.unreferenced || channel.temporary,
  )
    ? 2
    : 0;
}

if (require.main === module) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    () => {
      console.error(
        "Conferência incompleta. Confira o banco, os acessos e a estabilidade da cópia de uploads.",
      );
      process.exitCode = 1;
    },
  );
}
