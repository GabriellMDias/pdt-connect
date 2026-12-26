import { Injectable, Logger, NotFoundException, type MessageEvent } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { Observable, Subject, interval, merge } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { EmailService } from 'src/email/email.service';
import { ParametersService } from 'src/config/parameters/parameters.service';

type ScheduledActionType = 'db-script' | 'code-job' | 'report-email';
type ScheduledActionStatus = 'SUCCESS' | 'FAILED';
type CreatedNotification = Prisma.NotificationGetPayload<{ include: { recipients: true } }>;

@Injectable()
export class NotificationsService {
  private static readonly PARAM_EMAIL_ENABLED = 'NOTIFICACOES_EMAIL_ATIVADO';

  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly parameters: ParametersService,
  ) {}

  private readonly events$ = new Subject<{ userId: number; type: string; payload?: Record<string, any> }>();

  private emit(userId: number, type: string, payload?: Record<string, any>) {
    this.events$.next({ userId, type, payload });
  }

  stream(userId: number): Observable<MessageEvent> {
    const events$ = this.events$.pipe(
      filter((event) => event.userId === userId),
      map((event) => ({ type: event.type, data: JSON.stringify(event.payload ?? {}) }))
    );

    const keepAlive$ = interval(25000).pipe(map(() => ({ type: 'ping', data: '' })));

    return merge(events$, keepAlive$);
  }

  async create(createNotificationDto: CreateNotificationDto) {
    const created = await this.persist(this.prisma, createNotificationDto);
    this.dispatchCreated(created);
    return created;
  }

  private persist(db: Prisma.TransactionClient, createNotificationDto: CreateNotificationDto) {
    const { userIds, ...data } = createNotificationDto;

    return db.notification.create({
      data: {
        ...data,
        recipients: {
          create: userIds.map((userId) => ({ userId })),
        },
      },
      include: { recipients: true },
    });
  }

  // SSE and email cannot be rolled back. Call only after the database commit.
  dispatchCreated(created: CreatedNotification) {
    created.recipients.forEach((recipient) => {
      this.emit(recipient.userId, 'notification.created', { notificationId: created.id });
    });

    void this.sendEmailForNotification(created).catch((error) => {
      this.logger.warn(
        `Falha ao processar envio de e-mail da notificacao ${created.id}: ${this.getErrorMessage(error)}`,
      );
    });
  }

  async findMyNotifications(userId: number, page = 1, pageSize = 10) {
    const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    const safePageSize = Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : 10;
    const take = Math.min(100, safePageSize);
    const skip = (safePage - 1) * take;

    const [items, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notificationRecipient.findMany({
        where: { userId },
        select: {
          id: true,
          notificationId: true,
          userId: true,
          readAt: true,
          notification: {
            select: {
              id: true,
              type: true,
              title: true,
              message: true,
              data: true,
              createdAt: true,
            },
          },
        },
        orderBy: { notification: { createdAt: 'desc' } },
        skip,
        take,
      }),
      this.prisma.notificationRecipient.count({ where: { userId } }),
      this.prisma.notificationRecipient.count({ where: { userId, readAt: null } }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / take));

    return { items, page: safePage, pageSize: take, total, totalPages, unreadCount };
  }

  async markAsRead(userId: number, notificationId: number, read: boolean) {
    const readAt = read ? new Date() : null;
    const updated = await this.prisma.notificationRecipient.update({
      where: { notificationId_userId: { notificationId, userId } },
      data: { readAt },
    });
    this.emit(userId, 'notification.updated', { notificationId, read });
    return updated;
  }

  async markAllAsRead(userId: number) {
    const readAt = new Date();
    const result = await this.prisma.notificationRecipient.updateMany({
      where: { userId, readAt: null },
      data: { readAt },
    });
    this.emit(userId, 'notification.updated', { readAll: true });
    return result;
  }

  async deleteForUser(userId: number, notificationId: number) {
    const result = await this.prisma.notificationRecipient.deleteMany({
      where: { userId, notificationId },
    });
    this.emit(userId, 'notification.deleted', { notificationId });
    return result;
  }

  async saveCostCenterTypeCreated(
    db: Prisma.TransactionClient,
    costCenterTypeId: number,
    costCenterTypeDesc: string,
    userIds: number[],
  ) {
    if (userIds.length === 0) return null;

    return this.persist(db, {
      type: 'cost-center-type.created',
      title: 'Novo tipo de centro de custo criado',
      message: `Um novo tipo de centro de custo foi criado e precisa de rateio configurado (${costCenterTypeId} - ${costCenterTypeDesc}).`,
      data: { costCenterTypeId },
      userIds,
    });
  }

  async notifyScheduledActionResult(params: {
    actionType: ScheduledActionType;
    actionName: string;
    actionDescription?: string | null;
    status: ScheduledActionStatus;
    executedAt?: Date;
    error?: string | null;
    context?: string | null;
  }) {
    const users = await this.prisma.user.findMany({
      where: { recebeNotificacaoAcoesAgendadas: true },
      select: { id: true },
    });

    const userIds = users.map((user) => user.id);
    if (!userIds.length) return null;

    const success = params.status === 'SUCCESS';
    const title = success
      ? 'Acao agendada executada com sucesso'
      : 'Falha ao executar acao agendada';

    return this.create({
      type: success ? 'scheduled-action.success' : 'scheduled-action.failed',
      title,
      message: this.buildScheduledActionMessage(params),
      data: {
        actionType: params.actionType,
        actionName: params.actionName,
        actionDescription: params.actionDescription ?? null,
        status: params.status,
        executedAt: (params.executedAt ?? new Date()).toISOString(),
        error: params.status === 'FAILED' ? this.summarizeError(params.error) : null,
        context: params.context ?? null,
      },
      userIds,
    });
  }

  private async sendEmailForNotification(notification: {
    id: number;
    title: string;
    message: string;
    createdAt: Date;
    recipients: Array<{ userId: number }>;
  }) {
    const enabled = await this.isEmailNotificationEnabled();
    if (!enabled) return;

    const userIds = Array.from(new Set(notification.recipients.map((recipient) => recipient.userId)));
    if (!userIds.length) return;

    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true },
    });

    const recipients = this.uniqueEmails(users.map((user) => user.email));
    if (!recipients.length) return;

    const subject = this.buildEmailSubject(notification.title);
    const text = this.buildTextBody(notification);
    const html = this.buildHtmlBody(notification);

    const results = await Promise.allSettled(
      recipients.map((to) =>
        this.emailService.sendMail({
          to,
          subject,
          text,
          html,
        }),
      ),
    );

    const failed = results.filter((result) => result.status === 'rejected');
    if (failed.length) {
      this.logger.warn(
        `Falha ao enviar ${failed.length} de ${recipients.length} e-mail(s) da notificacao ${notification.id}.`,
      );
    }
  }

  private async isEmailNotificationEnabled(): Promise<boolean> {
    try {
      const param = await this.parameters.getRawEffectiveByCode<string>(
        NotificationsService.PARAM_EMAIL_ENABLED,
      );
      return this.toBoolean(param?.value);
    } catch (error) {
      if (error instanceof NotFoundException) return false;
      this.logger.warn(
        `Falha ao consultar ${NotificationsService.PARAM_EMAIL_ENABLED}: ${this.getErrorMessage(error)}`,
      );
      return false;
    }
  }

  private uniqueEmails(emails: Array<string | null | undefined>): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const raw of emails) {
      const email = String(raw ?? '').trim();
      const key = email.toLowerCase();
      if (!this.isValidEmail(email) || seen.has(key)) continue;
      seen.add(key);
      result.push(email);
    }

    return result;
  }

  private buildEmailSubject(title: string): string {
    const normalizedTitle = String(title ?? '').trim();
    return normalizedTitle
      ? `PDT Connect - ${this.sanitizeHeader(normalizedTitle)}`
      : 'PDT Connect - Nova notificacao';
  }

  private buildTextBody(notification: { title: string; message: string; createdAt: Date }): string {
    const title = String(notification.title ?? '').trim() || 'Nova notificacao';
    const message = String(notification.message ?? '').trim() || 'Voce recebeu uma nova notificacao.';
    const createdAt = this.formatDate(notification.createdAt);

    return [
      'PDT Connect',
      '',
      title,
      '',
      message,
      '',
      `Data/hora: ${createdAt}`,
      '',
      'Esta e uma mensagem automatica. Nao responda este e-mail.',
    ].join('\n');
  }

  private buildHtmlBody(notification: { title: string; message: string; createdAt: Date }): string {
    const title = String(notification.title ?? '').trim() || 'Nova notificacao';
    const message = String(notification.message ?? '').trim() || 'Voce recebeu uma nova notificacao.';
    const createdAt = this.formatDate(notification.createdAt);

    return `
      <div style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.5;">
        <h1 style="font-size: 18px; margin: 0 0 16px;">PDT Connect</h1>
        <h2 style="font-size: 16px; margin: 0 0 12px;">${this.escapeHtml(title)}</h2>
        <p style="font-size: 14px; margin: 0 0 16px;">${this.escapeHtml(message).replace(/\n/g, '<br>')}</p>
        <p style="font-size: 12px; color: #6b7280; margin: 0 0 16px;">Data/hora: ${this.escapeHtml(createdAt)}</p>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 16px 0;">
        <p style="font-size: 12px; color: #6b7280; margin: 0;">Esta e uma mensagem automatica. Nao responda este e-mail.</p>
      </div>
    `;
  }

  private buildScheduledActionMessage(params: {
    actionType: ScheduledActionType;
    actionName: string;
    actionDescription?: string | null;
    status: ScheduledActionStatus;
    executedAt?: Date;
    error?: string | null;
    context?: string | null;
  }): string {
    const lines = [
      `Tipo da acao: ${params.actionType}`,
      `Acao: ${String(params.actionName ?? '').trim() || 'Sem nome'}`,
    ];

    const description = String(params.actionDescription ?? '').trim();
    if (description) lines.push(`Descricao: ${description}`);

    lines.push(`Data/hora: ${this.formatDate(params.executedAt ?? new Date())}`);

    const context = String(params.context ?? '').trim();
    if (context) lines.push(`Contexto: ${context}`);

    if (params.status === 'FAILED') {
      lines.push(`Resumo do erro: ${this.summarizeError(params.error) || 'Erro nao informado.'}`);
    }

    return lines.join('\n');
  }

  private summarizeError(error: unknown): string {
    if (error === null || error === undefined) return '';

    const normalized = this.getErrorMessage(error)
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalized) return '';

    return normalized.length > 600
      ? `${normalized.slice(0, 600)}...`
      : normalized;
  }

  private formatDate(input: Date): string {
    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(date);
  }

  private toBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    const normalized = String(value ?? '').trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  private sanitizeHeader(value: string): string {
    return value.replace(/[\r\n]+/g, ' ').trim();
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
