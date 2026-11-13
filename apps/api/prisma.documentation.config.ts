import { defineConfig } from 'prisma/config';

// Documentation generation needs the schema only, never .env or a database URL.
export default defineConfig({ schema: 'prisma/schema.prisma' });
