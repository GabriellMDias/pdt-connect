import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import Joi from "joi";
import { DatabaseConnectionsModule } from "./database-connections/database-connections.module";
import { HealthModule } from "./health/health.module";
import { PdfExportModule } from "./pdf-export/pdf-export.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ReportDesignerModule } from "./report-designer/report-designer.module";
import { ReportExecutionsModule } from "./report-executions/report-executions.module";
import { ReportsModule } from "./reports/reports.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().required(),
        FRONTEND_URL: Joi.string().default("http://localhost:5173"),
        NODE_ENV: Joi.string().valid("development", "test", "production").default("development"),
        PORT: Joi.number().default(3000),
        SQL_STATEMENT_TIMEOUT_MS: Joi.number().min(100).max(120000).default(30000),
        PG_CONNECTION_TIMEOUT_MS: Joi.number().min(100).max(60000).default(10000),
        PDF_MAX_ROWS: Joi.number().min(1).max(10000).default(10000),
        PDF_RENDER_TIMEOUT_MS: Joi.number().min(1000).max(300000).default(60000),
        PUPPETEER_DISABLE_SANDBOX: Joi.boolean().default(false)
      })
    }),
    PrismaModule,
    HealthModule,
    DatabaseConnectionsModule,
    ReportsModule,
    ReportDesignerModule,
    ReportExecutionsModule,
    PdfExportModule
  ]
})
export class AppModule {}
