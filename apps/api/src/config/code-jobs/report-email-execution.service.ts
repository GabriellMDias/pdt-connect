import { Injectable } from "@nestjs/common";
import { Prisma, ReportEmailErrorCategory } from "@prisma/client";
import { createHash } from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { EmailService } from "src/email/email.service";
import { ReportPdfService } from "src/report-builder/report-pdf.service";
import { renderTemplate, templateContext } from "./report-email-templates";
import {
  resolveScheduledParameters,
  type ScheduledParameterValue,
} from "./report-email-parameters";

export class ScheduledActionExecutionError extends Error {
  constructor(
    message: string,
    readonly category: ReportEmailErrorCategory,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

@Injectable()
export class ReportEmailExecutionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdf: ReportPdfService,
    private readonly email: EmailService,
  ) {}

  async execute(
    codeJobId: number,
    context: {
      codeJobRunId: number;
      attempt: number;
      idempotencyKey: string;
      scheduledAt: Date;
    },
  ) {
    const started = Date.now();
    const schedule = await this.prisma.reportEmailSchedule.findUnique({
      where: { codeJobId },
      include: {
        codeJob: true,
        report: { include: { publishedVersion: true } },
        recipients: {
          include: {
            user: {
              select: { id: true, name: true, email: true, activeStatus: true },
            },
          },
        },
      },
    });
    if (!schedule)
      throw new ScheduledActionExecutionError(
        "Configuração de e-mail do relatório não encontrada.",
        ReportEmailErrorCategory.VALIDATION,
        false,
      );

    const previous = await this.prisma.reportEmailDelivery.findUnique({
      where: { idempotencyKey: context.idempotencyKey },
    });
    if (previous?.status === "SUCCESS" || previous?.status === "SKIPPED") {
      return {
        skipped: true,
        reason:
          previous.status === "SKIPPED"
            ? "Nenhum registro encontrado. Envio ignorado."
            : "Entrega já concluída com sucesso.",
        deliveryId: previous.id,
        attempt: previous.attemptCount,
      };
    }

    const recipientUserIdsSnapshot = schedule.recipients.map(
      (item) => item.user.id,
    );
    const recipientEmailsSnapshot = schedule.recipients.map((item) =>
      String(item.user.email ?? "").trim(),
    );
    const delivery = previous
      ? await this.prisma.reportEmailDelivery.update({
          where: { id: previous.id },
          data: {
            codeJobRunId: context.codeJobRunId,
            reportVersionId: schedule.report.publishedVersion?.id ?? null,
            status: "RUNNING",
            errorCategory: null,
            errorMessage: null,
            attemptCount: context.attempt,
            resolvedParameters: json({}),
            recipientUserIds: recipientUserIdsSnapshot,
            recipientEmails: recipientEmailsSnapshot,
            startedAt: new Date(),
            finishedAt: null,
            durationMs: null,
          },
        })
      : await this.prisma.reportEmailDelivery.create({
          data: {
            scheduleId: schedule.id,
            codeJobRunId: context.codeJobRunId,
            reportVersionId: schedule.report.publishedVersion?.id ?? null,
            idempotencyKey: context.idempotencyKey,
            status: "RUNNING",
            attemptCount: context.attempt,
            resolvedParameters: json({}),
            recipientUserIds: recipientUserIdsSnapshot,
            recipientEmails: recipientEmailsSnapshot,
          },
        });

    let category: ReportEmailErrorCategory =
      ReportEmailErrorCategory.VALIDATION;
    const deliveryId = delivery.id;
    try {
      if (!schedule.codeJob.enabled || !schedule.report.active)
        throw new ScheduledActionExecutionError(
          "Agendamento ou relatório está inativo.",
          ReportEmailErrorCategory.VALIDATION,
          false,
        );
      const version = schedule.report.publishedVersion;
      if (!version || version.status !== "PUBLISHED")
        throw new ScheduledActionExecutionError(
          "O relatório não possui versão publicada válida.",
          ReportEmailErrorCategory.VALIDATION,
          false,
        );
      const recipients = schedule.recipients
        .map((item) => item.user)
        .filter((user) => user.activeStatus && isValidEmail(user.email));
      if (
        !recipients.length ||
        recipients.length !== schedule.recipients.length
      )
        throw new ScheduledActionExecutionError(
          "Há destinatário inativo ou sem e-mail válido.",
          ReportEmailErrorCategory.VALIDATION,
          false,
        );

      const definitions = Array.isArray(version.parameters)
        ? (version.parameters as Array<{
            name: string;
            type?: string;
            required?: boolean;
          }>)
        : [];
      const resolvedParameters = resolveScheduledParameters(
        definitions,
        schedule.parameterValues as Record<string, ScheduledParameterValue>,
        context.scheduledAt,
        schedule.codeJob.timezone ?? "America/Sao_Paulo",
      );
      const recipientUserIds = recipients.map((user) => user.id);
      const recipientEmails = recipients.map((user) => user.email.trim());
      await this.prisma.reportEmailDelivery.update({
        where: { id: delivery.id },
        data: {
          reportVersionId: version.id,
          resolvedParameters: json(redact(resolvedParameters)),
          recipientUserIds,
          recipientEmails,
        },
      });

      category = ReportEmailErrorCategory.SQL;
      const pdf = await this.pdf.executeScheduled({
        reportId: schedule.reportId,
        versionMode: "PUBLISHED",
        parameters: resolvedParameters,
        userId: null,
        access: "scheduled",
      });
      category = ReportEmailErrorCategory.PDF;
      const execution = await this.prisma.reportExecution.findUnique({
        where: { id: pdf.executionId },
        select: { id: true, status: true },
      });
      if (!execution || execution.status !== "SUCCESS")
        throw new ScheduledActionExecutionError(
          "A geração do PDF não foi concluída.",
          ReportEmailErrorCategory.PDF,
          true,
        );

      if (pdf.empty === true) {
        await this.prisma.reportEmailDelivery.update({
          where: { id: delivery.id },
          data: {
            reportExecutionId: pdf.executionId,
            status: "SKIPPED",
            finishedAt: new Date(),
            durationMs: Date.now() - started,
          },
        });
        return {
          skipped: true,
          reason: "Nenhum registro encontrado. Envio ignorado.",
          deliveryId: delivery.id,
          reportVersionId: version.id,
          reportExecutionId: pdf.executionId,
          recipientCount: 0,
          attempt: context.attempt,
        };
      }

      const templateValues = templateContext(
        schedule.report.name,
        resolvedParameters,
        context.scheduledAt,
        schedule.codeJob.timezone ?? "America/Sao_Paulo",
      );
      const subject = renderTemplate(
        schedule.subjectTemplate,
        templateValues,
        true,
      );
      const body = renderTemplate(schedule.bodyTemplate, templateValues, false);
      category = ReportEmailErrorCategory.SMTP;
      await this.email.sendMail({
        // BCC prevents recipients of the same scheduled report from seeing
        // each other's addresses in the message headers.
        bcc: recipientEmails,
        messageId: scheduledMessageId(context.idempotencyKey),
        subject,
        text: body,
        html: `<div style="font-family:Arial,sans-serif;white-space:pre-wrap">${escapeHtml(body)}</div>`,
        attachments: [
          {
            filename: pdf.fileName,
            content: pdf.buffer,
            contentType: "application/pdf",
          },
        ],
      });

      await this.prisma.reportEmailDelivery.update({
        where: { id: delivery.id },
        data: {
          reportExecutionId: pdf.executionId,
          status: "SUCCESS",
          finishedAt: new Date(),
          durationMs: Date.now() - started,
        },
      });
      return {
        deliveryId: delivery.id,
        reportVersionId: version.id,
        reportExecutionId: pdf.executionId,
        recipientCount: recipients.length,
        attempt: context.attempt,
        format: schedule.format,
      };
    } catch (error) {
      const normalized = normalizeError(error, category);
      if (deliveryId) {
        await this.prisma.reportEmailDelivery
          .update({
            where: { id: deliveryId },
            data: {
              status: "FAILED",
              errorCategory: normalized.category,
              errorMessage: safeMessage(normalized.message),
              attemptCount: context.attempt,
              finishedAt: new Date(),
              durationMs: Date.now() - started,
            },
          })
          .catch(() => undefined);
      }
      throw normalized;
    }
  }
}

function normalizeError(error: unknown, category: ReportEmailErrorCategory) {
  if (error instanceof ScheduledActionExecutionError) return error;
  const message = safeMessage(
    error instanceof Error ? error.message : String(error),
  );
  const inferred = /timeout|tempo limite|statement timeout/i.test(message)
    ? ReportEmailErrorCategory.TIMEOUT
    : /pdf/i.test(message)
      ? ReportEmailErrorCategory.PDF
      : category;
  return new ScheduledActionExecutionError(
    message,
    inferred,
    inferred !== "VALIDATION",
  );
}

function safeMessage(value: string) {
  return String(value ?? "Erro não informado.")
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[CONEXAO]")
    .replace(/password\s*[=:]\s*[^\s,;]+/gi, "password=[REDACTED]")
    .slice(0, 1200);
}

function redact(values: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      /(password|senha|secret|token|credential)/i.test(key)
        ? "[REDACTED]"
        : value,
    ]),
  );
}

function json(value: unknown) {
  return value as Prisma.InputJsonValue;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim());
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function scheduledMessageId(idempotencyKey: string) {
  const digest = createHash("sha256")
    .update(idempotencyKey)
    .digest("hex")
    .slice(0, 32);
  return `<report-${digest}@pdt-connect.local>`;
}
