import { ReportEmailExecutionService } from "./report-email-execution.service";

describe("ReportEmailExecutionService", () => {
  const schedule = {
    id: "11111111-1111-4111-8111-111111111111",
    reportId: "22222222-2222-4222-8222-222222222222",
    format: "PDF",
    parameterValues: { loja: { mode: "STATIC", value: 1 } },
    subjectTemplate: "{{report.name}}",
    bodyTemplate: "Gerado em {{execution.date}}",
    codeJob: { enabled: true, timezone: "America/Sao_Paulo" },
    report: {
      active: true,
      name: "Relatório de Venda",
      publishedVersion: {
        id: "33333333-3333-4333-8333-333333333333",
        status: "PUBLISHED",
        parameters: [{ name: "loja", type: "integer" }],
      },
    },
    recipients: [
      {
        user: {
          id: 10,
          name: "Usuário A",
          email: "a@example.com",
          activeStatus: true,
        },
      },
    ],
  };

  function setup(previous: unknown = null) {
    const prisma = {
      reportEmailSchedule: {
        findUnique: jest.fn().mockResolvedValue(schedule),
      },
      reportEmailDelivery: {
        findUnique: jest.fn().mockResolvedValue(previous),
        create: jest.fn().mockResolvedValue({ id: "delivery-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      reportExecution: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "execution-1", status: "SUCCESS" }),
      },
    };
    const pdf = {
      executeScheduled: jest.fn().mockResolvedValue({
        empty: false,
        executionId: "execution-1",
        fileName: "report.pdf",
        buffer: Buffer.from("pdf"),
      }),
    };
    const email = { sendMail: jest.fn().mockResolvedValue(undefined) };
    return {
      prisma,
      pdf,
      email,
      service: new ReportEmailExecutionService(
        prisma as never,
        pdf as never,
        email as never,
      ),
    };
  }

  it("uses only PUBLISHED through the central PDF engine and sends one attachment", async () => {
    const ctx = setup();
    await ctx.service.execute(7, {
      codeJobRunId: 9,
      attempt: 1,
      idempotencyKey: "occurrence-1",
      scheduledAt: new Date("2026-09-20T12:00:00.000Z"),
    });
    expect(ctx.pdf.executeScheduled).toHaveBeenCalledWith(
      expect.objectContaining({
        reportId: schedule.reportId,
        versionMode: "PUBLISHED",
        access: "scheduled",
        userId: null,
      }),
    );
    expect(ctx.email.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        bcc: ["a@example.com"],
        messageId: expect.stringMatching(
          /^<report-[0-9a-f]{32}@pdt-connect\.local>$/,
        ),
        attachments: [expect.objectContaining({ filename: "report.pdf" })],
      }),
    );
    expect(ctx.email.sendMail.mock.calls[0][0]).not.toHaveProperty("to");
    expect(ctx.prisma.reportEmailDelivery.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "SUCCESS" }),
      }),
    );
  });

  it("does not send again when the occurrence already succeeded", async () => {
    const ctx = setup({ id: "delivery-1", status: "SUCCESS", attemptCount: 1 });
    await expect(
      ctx.service.execute(7, {
        codeJobRunId: 10,
        attempt: 2,
        idempotencyKey: "occurrence-1",
        scheduledAt: new Date(),
      }),
    ).resolves.toEqual(expect.objectContaining({ skipped: true }));
    expect(ctx.pdf.executeScheduled).not.toHaveBeenCalled();
    expect(ctx.email.sendMail).not.toHaveBeenCalled();
  });

  it("records a failed delivery when validation stops execution", async () => {
    const ctx = setup();
    ctx.prisma.reportEmailSchedule.findUnique.mockResolvedValue({
      ...schedule,
      report: { ...schedule.report, active: false },
    });

    await expect(
      ctx.service.execute(7, {
        codeJobRunId: 11,
        attempt: 1,
        idempotencyKey: "occurrence-invalid",
        scheduledAt: new Date("2026-09-20T12:00:00.000Z"),
      }),
    ).rejects.toMatchObject({ category: "VALIDATION", retryable: false });

    expect(ctx.prisma.reportEmailDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "RUNNING" }),
      }),
    );
    expect(ctx.prisma.reportEmailDelivery.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          errorCategory: "VALIDATION",
        }),
      }),
    );
    expect(ctx.pdf.executeScheduled).not.toHaveBeenCalled();
    expect(ctx.email.sendMail).not.toHaveBeenCalled();
  });

  it("records an empty report as SKIPPED without sending mail", async () => {
    const ctx = setup();
    ctx.pdf.executeScheduled.mockResolvedValue({
      empty: true,
      executionId: "execution-1",
    } as never);
    await expect(
      ctx.service.execute(7, {
        codeJobRunId: 12,
        attempt: 1,
        idempotencyKey: "empty-occurrence",
        scheduledAt: new Date(),
      }),
    ).resolves.toMatchObject({ skipped: true, recipientCount: 0 });
    expect(ctx.email.sendMail).not.toHaveBeenCalled();
    expect(ctx.prisma.reportEmailDelivery.update).toHaveBeenLastCalledWith({
      where: { id: "delivery-1" },
      data: expect.objectContaining({
        status: "SKIPPED",
        reportExecutionId: "execution-1",
        finishedAt: expect.any(Date),
      }),
    });
  });

  it("does not repeat an occurrence previously skipped for lack of data", async () => {
    const ctx = setup({ id: "delivery-1", status: "SKIPPED", attemptCount: 1 });
    await expect(
      ctx.service.execute(7, {
        codeJobRunId: 13,
        attempt: 2,
        idempotencyKey: "empty-occurrence",
        scheduledAt: new Date(),
      }),
    ).resolves.toMatchObject({ skipped: true });
    expect(ctx.pdf.executeScheduled).not.toHaveBeenCalled();
    expect(ctx.email.sendMail).not.toHaveBeenCalled();
    expect(ctx.prisma.reportEmailDelivery.update).not.toHaveBeenCalled();
  });
});
