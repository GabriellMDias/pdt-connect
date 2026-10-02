import { CodeJobsService } from "./code-jobs.service";

describe("Report email job completion", () => {
  it.each([true, false])(
    "records skipped=%s and only notifies after an actual delivery",
    async (skipped) => {
      const job = {
        id: 7,
        handler: "report-email:test",
        actionType: "REPORT_EMAIL",
        enabled: true,
        name: "Cupons",
        description: null,
        notificarSucesso: true,
        notificarFalha: true,
        maxAttempts: 3,
        retryDelaySeconds: 1,
      };
      const prisma = {
        codeJob: {
          findUnique: jest.fn().mockResolvedValue(job),
          update: jest.fn().mockResolvedValue({}),
        },
        codeJobRun: {
          create: jest.fn().mockResolvedValue({ id: 9 }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const client = {
        query: jest.fn().mockResolvedValue({ rows: [{ ok: true }] }),
      };
      const pg = {
        withClient: jest
          .fn()
          .mockImplementation((callback) => callback(client)),
      };
      const notifications = {
        notifyScheduledActionResult: jest.fn().mockResolvedValue(undefined),
      };
      const reportEmail = {
        execute: jest
          .fn()
          .mockResolvedValue({
            skipped,
            reason: skipped ? "Nenhum registro encontrado." : undefined,
          }),
      };
      const service = new CodeJobsService(
        {} as never,
        prisma as never,
        pg as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        notifications as never,
        reportEmail as never,
      );
      await (
        service as unknown as {
          executeJob(id: number, source: string): Promise<unknown>;
        }
      ).executeJob(7, "SCHEDULE");
      expect(reportEmail.execute).toHaveBeenCalledTimes(1);
      expect(prisma.codeJobRun.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: skipped ? "SKIPPED" : "SUCCESS",
            attemptCount: 1,
          }),
        }),
      );
      expect(prisma.codeJob.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            lastStatus: skipped ? "SKIPPED" : "SUCCESS",
          }),
        }),
      );
      expect(notifications.notifyScheduledActionResult).toHaveBeenCalledTimes(
        skipped ? 0 : 1,
      );
      expect(client.query).toHaveBeenLastCalledWith(
        "SELECT pg_advisory_unlock($1, $2)",
        [764001, 7],
      );
    },
  );
});
