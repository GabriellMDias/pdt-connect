import {
  InternalServerErrorException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ReportOutputType } from "@prisma/client";
import puppeteer from "puppeteer";
import { isPdfRequestAllowed, ReportPdfService } from "./report-pdf.service";

describe("ReportPdfService", () => {
  afterEach(() => jest.restoreAllMocks());

  it("does not launch Chromium for an empty scheduled report", async () => {
    const launch = jest.spyOn(puppeteer, "launch");
    const engine = {
      execute: jest
        .fn()
        .mockImplementation(async (_request, finalize) =>
          finalize({ executionId: "empty-execution", rowCount: 0 }),
        ),
    };
    const service = new ReportPdfService(
      engine as never,
      { get: jest.fn() } as never,
    );
    await expect(
      service.executeScheduled({
        reportId: "report-1",
        versionMode: "PUBLISHED",
        access: "scheduled",
        userId: null,
      }),
    ).resolves.toEqual({ empty: true, executionId: "empty-execution" });
    expect(launch).not.toHaveBeenCalled();
    expect(engine.execute).toHaveBeenCalledWith(
      expect.objectContaining({ outputType: ReportOutputType.SCHEDULED_EMAIL }),
      expect.any(Function),
    );
  });

  it("returns a sanitized error when Chromium cannot start", async () => {
    jest
      .spyOn(puppeteer, "launch")
      .mockRejectedValue(new Error("chromium failed"));
    const engine = {
      execute: jest.fn().mockImplementation(async (_request, finalize) =>
        finalize({
          executionId: "execution-1",
          report: { id: "report-1", key: "sales", name: "Sales" },
          version: { id: "version-1", version: 1, status: "PUBLISHED" },
          rendered: {
            html: "<html><body>Sales</body></html>",
            pageCount: 1,
            pageConfig: { widthPx: 300, heightPx: 400 },
          },
          rowCount: 1,
        }),
      ),
    };
    const config = { get: jest.fn() };
    const service = new ReportPdfService(engine as never, config as never);

    await expect(
      service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        parameters: {},
        userId: 1,
        access: "runtime",
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(engine.execute).toHaveBeenCalledWith(
      expect.objectContaining({ outputType: ReportOutputType.PDF }),
      expect.any(Function),
    );
  });

  it("always closes page and browser after a PDF rendering error", async () => {
    const page = {
      setDefaultTimeout: jest.fn(),
      setDefaultNavigationTimeout: jest.fn(),
      setJavaScriptEnabled: jest.fn(),
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      setContent: jest.fn(),
      waitForNetworkIdle: jest.fn().mockResolvedValue(undefined),
      emulateMediaType: jest.fn(),
      page: jest.fn(),
      pdf: jest.fn().mockRejectedValue(new Error("pdf failed")),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const browser = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(puppeteer, "launch").mockResolvedValue(browser as never);
    const engine = {
      execute: jest.fn().mockImplementation(async (_request, finalize) =>
        finalize({
          executionId: "execution-1",
          report: { id: "r", key: "sales", name: "Sales" },
          version: { id: "v", version: 1, status: "PUBLISHED" },
          rendered: {
            html: "<html></html>",
            pageCount: 1,
            pageConfig: { widthPx: 300, heightPx: 400 },
          },
          rowCount: 1,
        }),
      ),
    };
    const service = new ReportPdfService(
      engine as never,
      { get: jest.fn() } as never,
    );

    await expect(
      service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        parameters: {},
        userId: 1,
        access: "runtime",
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(page.close).toHaveBeenCalledTimes(1);
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it("keeps the scheduled output type for future email jobs", async () => {
    jest
      .spyOn(puppeteer, "launch")
      .mockRejectedValue(new Error("expected test failure"));
    const engine = {
      execute: jest.fn().mockImplementation(async (_request, finalize) =>
        finalize({
          executionId: "execution-1",
          report: { id: "r", key: "sales", name: "Sales" },
          version: { id: "v", version: 1, status: "PUBLISHED" },
          rendered: {
            html: "<html></html>",
            pageCount: 1,
            pageConfig: { widthPx: 300, heightPx: 400 },
          },
          rowCount: 1,
        }),
      ),
    };
    const service = new ReportPdfService(
      engine as never,
      { get: jest.fn() } as never,
    );
    await expect(
      service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        parameters: {},
        userId: 1,
        access: "scheduled",
        outputType: ReportOutputType.SCHEDULED_EMAIL,
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(engine.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        outputType: ReportOutputType.SCHEDULED_EMAIL,
      }),
      expect.any(Function),
    );
  });

  it("blocks every network protocol by default and allows only explicitly configured HTTPS image hosts", () => {
    expect(isPdfRequestAllowed("about:blank")).toBe(true);
    expect(isPdfRequestAllowed("data:image/png;base64,aGVsbG8=")).toBe(true);
    expect(isPdfRequestAllowed("file:///etc/passwd")).toBe(false);
    expect(isPdfRequestAllowed("http://169.254.169.254/latest/meta-data")).toBe(
      false,
    );
    expect(isPdfRequestAllowed("https://example.com/logo.png")).toBe(false);
    expect(
      isPdfRequestAllowed("https://example.com/logo.png", ["example.com"]),
    ).toBe(true);
    expect(
      isPdfRequestAllowed("https://localhost/logo.png", ["localhost"]),
    ).toBe(false);
  });

  it("rejects excess concurrent Chromium renders instead of launching unbounded processes", async () => {
    let finishPdf!: (value: Uint8Array) => void;
    const pdfResult = new Promise<Uint8Array>((resolve) => {
      finishPdf = resolve;
    });
    const page = {
      setDefaultTimeout: jest.fn(),
      setDefaultNavigationTimeout: jest.fn(),
      setJavaScriptEnabled: jest.fn(),
      setRequestInterception: jest.fn(),
      on: jest.fn(),
      setContent: jest.fn(),
      waitForNetworkIdle: jest.fn().mockResolvedValue(undefined),
      emulateMediaType: jest.fn(),
      pdf: jest.fn().mockReturnValue(pdfResult),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const browser = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(puppeteer, "launch").mockResolvedValue(browser as never);
    const engine = {
      execute: jest.fn().mockImplementation(async (_request, finalize) =>
        finalize({
          executionId: "execution-1",
          report: { id: "r", key: "sales", name: "Sales" },
          version: { id: "v", version: 1, status: "PUBLISHED" },
          rendered: {
            html: "<html></html>",
            pageCount: 1,
            pageConfig: { widthPx: 300, heightPx: 400 },
          },
          rowCount: 1,
        }),
      ),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === "REPORT_PDF_MAX_CONCURRENCY"
          ? 1
          : key === "REPORT_PDF_MAX_QUEUE"
            ? 0
            : undefined,
      ),
    };
    const service = new ReportPdfService(engine as never, config as never);
    const first = service.execute({
      reportKey: "sales",
      versionMode: "PUBLISHED",
      parameters: {},
      userId: 1,
      access: "runtime",
    });
    await new Promise((resolve) => setImmediate(resolve));

    await expect(
      service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        parameters: {},
        userId: 1,
        access: "runtime",
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(puppeteer.launch).toHaveBeenCalledTimes(1);

    finishPdf(new Uint8Array([37, 80, 68, 70]));
    await expect(first).resolves.toEqual(
      expect.objectContaining({ executionId: "execution-1" }),
    );
  });
});
