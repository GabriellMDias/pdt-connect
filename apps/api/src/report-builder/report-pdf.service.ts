import {
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ReportOutputType } from "@prisma/client";
import puppeteer, { type Browser, type Page } from "puppeteer";
import {
  ReportExecutionEngineService,
  type ReportExecutionRequest,
  type PreparedReport,
} from "./report-execution-engine.service";
import {
  parseAllowedImageHosts,
  sanitizeImageUrl,
} from "./report-renderer.service";

@Injectable()
export class ReportPdfService {
  private readonly logger = new Logger(ReportPdfService.name);
  private activeRenders = 0;
  private readonly renderQueue: Array<{
    resolve: (release: () => void) => void;
    reject: (error: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];

  constructor(
    private readonly engine: ReportExecutionEngineService,
    private readonly config: ConfigService,
  ) {}

  execute(
    request: Omit<ReportExecutionRequest, "outputType"> & {
      outputType?: Extract<ReportOutputType, "PDF" | "SCHEDULED_EMAIL">;
    },
  ) {
    const { outputType = ReportOutputType.PDF, ...executionRequest } = request;
    return this.engine.execute(
      { ...executionRequest, outputType },
      (prepared) => this.renderPrepared(prepared),
    );
  }

  executeScheduled(request: Omit<ReportExecutionRequest, "outputType">) {
    return this.engine.execute(
      { ...request, outputType: ReportOutputType.SCHEDULED_EMAIL },
      async (prepared) => {
        if (prepared.rowCount === 0)
          return { empty: true as const, executionId: prepared.executionId };
        return {
          empty: false as const,
          ...(await this.renderPrepared(prepared)),
        };
      },
    );
  }

  private async renderPrepared(prepared: PreparedReport) {
    return {
      executionId: prepared.executionId,
      fileName: fileName(prepared.report.name),
      buffer: await this.render(
        prepared.rendered.html,
        prepared.rendered.pageConfig.widthPx,
        prepared.rendered.pageConfig.heightPx,
      ),
    };
  }

  /** Uses the same isolated, bounded renderer for dashboard table exports. */
  renderTable(html: string) {
    return this.render(html, 1123, 794);
  }

  private async render(html: string, width: number, height: number) {
    const timeout = Math.min(
      Math.max(
        this.config.get<number>("REPORT_PDF_TIMEOUT_MS") ?? 60_000,
        1_000,
      ),
      180_000,
    );
    const disableSandbox =
      this.config.get<string>("REPORT_PDF_DISABLE_SANDBOX") === "true";
    const allowedImageHosts = parseAllowedImageHosts(
      this.config.get<string>("REPORT_IMAGE_HTTPS_HOSTS"),
    );
    const release = await this.acquireRenderSlot(timeout);
    let browser: Browser | undefined;
    let page: Page | undefined;
    try {
      browser = await puppeteer.launch({
        headless: true,
        timeout,
        args: disableSandbox
          ? ["--no-sandbox", "--disable-setuid-sandbox"]
          : [],
      });
      page = await browser.newPage();
      page.setDefaultTimeout(timeout);
      page.setDefaultNavigationTimeout(timeout);
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        if (isPdfRequestAllowed(request.url(), allowedImageHosts))
          void request.continue().catch(() => undefined);
        else void request.abort("blockedbyclient").catch(() => undefined);
      });
      await page.setContent(html, {
        waitUntil: "domcontentloaded",
        timeout,
      });
      await page
        .waitForNetworkIdle({
          idleTime: 250,
          timeout: Math.min(timeout, 5_000),
        })
        .catch(() => undefined);
      await page.emulateMediaType("print");
      const pdf = await page.pdf({
        width: `${Math.max(1, width)}px`,
        height: `${Math.max(1, height)}px`,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
        printBackground: true,
        preferCSSPageSize: false,
        timeout,
      });
      return Buffer.from(pdf);
    } catch (error) {
      this.logger.error(`Falha ao gerar PDF: ${safeTechnicalMessage(error)}`);
      throw new InternalServerErrorException(
        "Não foi possível gerar o PDF do relatório.",
      );
    } finally {
      await page?.close().catch(() => undefined);
      await browser?.close().catch(() => undefined);
      release();
    }
  }

  private acquireRenderSlot(timeout: number): Promise<() => void> {
    const maxConcurrency = boundedConfig(
      this.config,
      "REPORT_PDF_MAX_CONCURRENCY",
      2,
      1,
      8,
    );
    const maxQueue = boundedConfig(
      this.config,
      "REPORT_PDF_MAX_QUEUE",
      10,
      0,
      100,
    );
    if (this.activeRenders < maxConcurrency) {
      this.activeRenders += 1;
      return Promise.resolve(() => this.releaseRenderSlot());
    }
    if (this.renderQueue.length >= maxQueue)
      throw new ServiceUnavailableException(
        "A fila de geração de PDF está cheia. Tente novamente em instantes.",
      );
    return new Promise((resolve, reject) => {
      const queued = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.renderQueue.indexOf(queued);
          if (index >= 0) this.renderQueue.splice(index, 1);
          reject(
            new ServiceUnavailableException(
              "Tempo limite aguardando a geração de PDF.",
            ),
          );
        }, timeout),
      };
      this.renderQueue.push(queued);
    });
  }

  private releaseRenderSlot() {
    const next = this.renderQueue.shift();
    if (next) {
      clearTimeout(next.timer);
      next.resolve(() => this.releaseRenderSlot());
      return;
    }
    this.activeRenders = Math.max(0, this.activeRenders - 1);
  }
}

function protocolOf(value: string) {
  try {
    return new URL(value).protocol;
  } catch {
    return "";
  }
}

export function isPdfRequestAllowed(
  value: string,
  allowedImageHosts: readonly string[] = [],
) {
  const protocol = protocolOf(value);
  return (
    protocol === "about:" ||
    ((protocol === "https:" || protocol === "data:") &&
      Boolean(sanitizeImageUrl(value, allowedImageHosts)))
  );
}

function fileName(name: string) {
  const slug =
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "relatorio";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `report-${slug}-${stamp}.pdf`;
}

function safeTechnicalMessage(error: unknown) {
  return (error instanceof Error ? error.message : String(error))
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[CONEXAO]")
    .slice(0, 1000);
}

function boundedConfig(
  config: ConfigService,
  key: string,
  fallback: number,
  min: number,
  max: number,
) {
  const raw = Number(config.get<number | string>(key) ?? fallback);
  return Math.min(
    Math.max(Number.isFinite(raw) ? Math.trunc(raw) : fallback, min),
    max,
  );
}
