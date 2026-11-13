import { defineConfig } from "prisma/config";

// Selected only by the disposable test harness. Never loads .env.
const url = process.env.PDT_TEST_DATABASE_URL;
if (!url) throw new Error("Use the disposable PostgreSQL test harness.");
const parsed = new URL(url);
if (
  parsed.hostname !== "127.0.0.1" ||
  !/^\/pdt_test_[a-f0-9]{32}$/.test(parsed.pathname)
) {
  throw new Error("Expected a disposable test database on loopback.");
}
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: process.env.PDT_TEST_MIGRATIONS_PATH || "prisma/migrations" },
  datasource: { url },
});
