import { Injectable, InternalServerErrorException, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import puppeteer, { type Browser, type Page } from "puppeteer";
import type { ReportPageConfig } from "@poc-report-builder/shared";
import { technicalErrorMessage, technicalErrorStack } from "../common/redact-sensitive";
import { ReportExecutionsService } from "../report-executions/report-executions.service";
import { ReportsService } from "../reports/reports.service";
import { ExportPdfDto } from "./dto/export-pdf.dto";

export function prepareReportHtmlForPdf(html: string, pageConfig: ReportPageConfig): string {
  const contentWidth = Math.max(1, pageConfig.widthPx - pageConfig.marginLeft - pageConfig.marginRight);
  const contentHeight = Math.max(1, pageConfig.heightPx - pageConfig.marginTop - pageConfig.marginBottom);
  const pdfCss = `<style id="pdf-export-style">
      html, body {
        width: ${contentWidth}px;
        min-height: ${contentHeight}px;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      .report-page {
        width: ${contentWidth}px !important;
        height: ${contentHeight}px !important;
        min-height: ${contentHeight}px !important;
        margin: 0 !important;
        box-shadow: none !important;
        border: 0 !important;
        page-break-after: always;
        break-after: page;
      }
      .report-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .report-content {
        left: 0 !important;
        top: 0 !important;
        width: ${contentWidth}px !important;
      }
      .report-page-footer {
        left: 0 !important;
        bottom: 0 !important;
        width: ${contentWidth}px !important;
      }
    </style>`;

  return html.includes("</head>") ? html.replace("</head>", `${pdfCss}</head>`) : `${html}${pdfCss}`;
}

export function pdfPageOptions(pageConfig: ReportPageConfig) {
  return {
    width: `${pageConfig.widthPx}px`,
    height: `${pageConfig.heightPx}px`,
    margin: {
      top: `${Math.max(0, pageConfig.marginTop)}px`,
      right: `${Math.max(0, pageConfig.marginRight)}px`,
      bottom: `${Math.max(0, pageConfig.marginBottom)}px`,
      left: `${Math.max(0, pageConfig.marginLeft)}px`
    }
  };
}

@Injectable()
export class PdfExportService {
  private readonly logger = new Logger(PdfExportService.name);

  constructor(
    private readonly reportsService: ReportsService,
    private readonly reportExecutionsService: ReportExecutionsService,
    private readonly configService: ConfigService
  ) {}

  async exportReport(reportId: string, dto: ExportPdfDto) {
    const report = await this.reportsService.findOne(reportId);

    // Limitação da POC: a geração é síncrona; produção deve usar fila e workers isolados.
    const preview = await this.reportExecutionsService.executePdfReport(reportId, {
      parameters: dto.parameters,
      limit: dto.limit ?? 500
    });
    const html = prepareReportHtmlForPdf(preview.html, report.layout.pageConfig);
    const renderTimeoutMs = this.configService.get<number>("PDF_RENDER_TIMEOUT_MS") ?? 60000;
    const disableSandbox = this.configService.get<boolean>("PUPPETEER_DISABLE_SANDBOX") ?? false;
    let browser: Browser | null = null;
    let page: Page | null = null;

    try {
      browser = await puppeteer.launch({
        headless: true,
        timeout: renderTimeoutMs,
        args: disableSandbox ? ["--no-sandbox", "--disable-setuid-sandbox"] : []
      });
      page = await browser.newPage();
      page.setDefaultTimeout(renderTimeoutMs);
      page.setDefaultNavigationTimeout(renderTimeoutMs);
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        const protocol = this.requestProtocol(request.url());
        if (protocol === "http:" || protocol === "https:" || protocol === "data:" || protocol === "about:") {
          void request.continue().catch(() => undefined);
          return;
        }
        void request.abort("blockedbyclient").catch(() => undefined);
      });
      await page.setContent(html, { waitUntil: "domcontentloaded", timeout: renderTimeoutMs });
      await page.waitForNetworkIdle({ idleTime: 500, timeout: Math.min(renderTimeoutMs, 5000) }).catch(() => undefined);
      await page.emulateMediaType("print");

      const pdf = await page.pdf({
        ...pdfPageOptions(report.layout.pageConfig),
        printBackground: true,
        timeout: renderTimeoutMs
      });

      return {
        fileName: this.fileName(report.name),
        buffer: Buffer.from(pdf)
      };
    } catch (error) {
      this.logger.error(
        `Falha ao gerar PDF do relatório ${reportId}: ${technicalErrorMessage(error)}`,
        technicalErrorStack(error)
      );
      throw new InternalServerErrorException("Não foi possível gerar o PDF do relatório.");
    } finally {
      await page?.close().catch((error: unknown) => {
        this.logger.warn(`Falha ao fechar pagina Puppeteer: ${technicalErrorMessage(error)}`);
      });
      await browser?.close().catch((error: unknown) => {
        this.logger.warn(`Falha ao fechar Chromium: ${technicalErrorMessage(error)}`);
      });
    }
  }

  private requestProtocol(url: string): string {
    try {
      return new URL(url).protocol;
    } catch {
      return "";
    }
  }

  private fileName(reportName: string): string {
    return `report-${this.slugify(reportName)}-${this.timestamp()}.pdf`;
  }

  private timestamp(): string {
    const date = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");

    return [
      date.getFullYear(),
      pad(date.getMonth() + 1),
      pad(date.getDate()),
      "-",
      pad(date.getHours()),
      pad(date.getMinutes()),
      pad(date.getSeconds())
    ].join("");
  }

  private slugify(value: string): string {
    const slug = value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    return slug || "relatorio";
  }

}
