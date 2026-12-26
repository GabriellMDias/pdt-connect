import { NotificationsService } from './notifications.service';

function flushPromises() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('NotificationsService', () => {
  function makeService({
    emailEnabled = true,
    sendMailRejects = false,
    users = [
      { id: 1, email: 'usuario1@empresa.com.br' },
      { id: 2, email: 'usuario2@empresa.com.br' },
    ],
  } = {}) {
    const created = {
      id: 10,
      type: 'test',
      title: 'Aviso importante',
      message: 'Mensagem da notificacao',
      data: null,
      createdAt: new Date('2026-06-15T12:00:00.000Z'),
      recipients: [{ id: 100, notificationId: 10, userId: 1 }, { id: 101, notificationId: 10, userId: 2 }],
    };

    const prisma = {
      notification: {
        create: jest.fn().mockResolvedValue(created),
      },
      notificationRecipient: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      user: {
        findMany: jest.fn().mockResolvedValue(users),
      },
      $transaction: jest.fn(async (queries: Array<Promise<unknown>>) =>
        Promise.all(queries),
      ),
    };

    const emailService = {
      sendMail: sendMailRejects
        ? jest.fn().mockRejectedValue(new Error('SMTP indisponivel'))
        : jest.fn().mockResolvedValue(undefined),
    };

    const parameters = {
      getRawEffectiveByCode: jest.fn().mockResolvedValue({
        value: emailEnabled ? 'true' : 'false',
      }),
    };

    const service = new NotificationsService(
      prisma as any,
      emailService as any,
      parameters as any,
    );

    return { service, prisma, emailService, parameters, created };
  }

  it('creates the internal notification and sends e-mails when enabled', async () => {
    const { service, prisma, emailService } = makeService({
      users: [
        { id: 1, email: 'usuario1@empresa.com.br' },
        { id: 2, email: 'USUARIO1@empresa.com.br' },
        { id: 3, email: '' },
      ],
    });

    await service.create({
      type: 'test',
      title: 'Aviso importante',
      message: 'Mensagem da notificacao',
      userIds: [1, 2],
    });
    await flushPromises();

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(emailService.sendMail).toHaveBeenCalledTimes(1);
    expect(emailService.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'usuario1@empresa.com.br',
        subject: 'PDT Connect - Aviso importante',
      }),
    );
  });

  it('keeps the cost center notification on the supplied client and defers delivery until dispatch', async () => {
    const { service, prisma, emailService, parameters, created } = makeService();
    const tx = { notification: { create: jest.fn().mockResolvedValue(created) } };
    const events: unknown[] = [];
    const subscription = service.stream(1).subscribe(event => events.push(event));
    try {
      const saved = await service.saveCostCenterTypeCreated(tx as any, 101, 'Synthetic type', [1, 2]);
      expect(prisma.notification.create).not.toHaveBeenCalled();
      expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          type: 'cost-center-type.created',
          data: { costCenterTypeId: 101 },
          recipients: { create: [{ userId: 1 }, { userId: 2 }] },
        }),
      }));
      expect(events).toEqual([]);
      expect(parameters.getRawEffectiveByCode).not.toHaveBeenCalled();
      expect(emailService.sendMail).not.toHaveBeenCalled();

      service.dispatchCreated(saved);
      await flushPromises();
      expect(events).toEqual([{ type: 'notification.created', data: JSON.stringify({ notificationId: created.id }) }]);
      expect(emailService.sendMail).toHaveBeenCalledTimes(2);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('lists notifications with pagination, unread count and an explicit stable contract', async () => {
    const { service, prisma } = makeService();
    const item = {
      id: 100,
      notificationId: 10,
      userId: 1,
      readAt: null,
      notification: {
        id: 10,
        type: 'test',
        title: 'Aviso importante',
        message: 'Mensagem da notificacao',
        data: null,
        createdAt: new Date('2026-06-15T12:00:00.000Z'),
      },
    };
    prisma.notificationRecipient.findMany.mockResolvedValue([item]);
    prisma.notificationRecipient.count
      .mockResolvedValueOnce(21)
      .mockResolvedValueOnce(4);

    await expect(service.findMyNotifications(1, 2, 10)).resolves.toEqual({
      items: [item],
      page: 2,
      pageSize: 10,
      total: 21,
      totalPages: 3,
      unreadCount: 4,
    });

    expect(prisma.notificationRecipient.findMany).toHaveBeenCalledWith({
      where: { userId: 1 },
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
      skip: 10,
      take: 10,
    });
    expect(prisma.notificationRecipient.count).toHaveBeenNthCalledWith(1, {
      where: { userId: 1 },
    });
    expect(prisma.notificationRecipient.count).toHaveBeenNthCalledWith(2, {
      where: { userId: 1, readAt: null },
    });
  });

  it('caps the notification page size at one hundred records', async () => {
    const { service, prisma } = makeService();

    await service.findMyNotifications(1, 1, 500);

    expect(prisma.notificationRecipient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 100 }),
    );
  });

  it('marks only the current user recipient as read', async () => {
    const { service, prisma } = makeService();
    const updated = {
      id: 100,
      notificationId: 10,
      userId: 1,
      readAt: new Date('2026-07-28T12:00:00.000Z'),
    };
    prisma.notificationRecipient.update.mockResolvedValue(updated);

    await expect(service.markAsRead(1, 10, true)).resolves.toBe(updated);

    expect(prisma.notificationRecipient.update).toHaveBeenCalledWith({
      where: {
        notificationId_userId: { notificationId: 10, userId: 1 },
      },
      data: { readAt: expect.any(Date) },
    });
  });

  it('does not send e-mails when notification e-mail is disabled', async () => {
    const { service, emailService } = makeService({ emailEnabled: false });

    await service.create({
      type: 'test',
      title: 'Aviso importante',
      message: 'Mensagem da notificacao',
      userIds: [1, 2],
    });
    await flushPromises();

    expect(emailService.sendMail).not.toHaveBeenCalled();
  });

  it('keeps creating internal notifications when SMTP send fails', async () => {
    const { service, prisma, emailService } = makeService({ sendMailRejects: true });

    await expect(
      service.create({
        type: 'test',
        title: 'Aviso importante',
        message: 'Mensagem da notificacao',
        userIds: [1, 2],
      }),
    ).resolves.toEqual(expect.objectContaining({ id: 10 }));
    await flushPromises();

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(emailService.sendMail).toHaveBeenCalled();
  });

  it('creates scheduled action notifications for opted-in users', async () => {
    const { service, prisma } = makeService({
      users: [
        { id: 1, email: 'usuario1@empresa.com.br' },
        { id: 2, email: 'usuario2@empresa.com.br' },
      ],
    });

    await service.notifyScheduledActionResult({
      actionType: 'db-script',
      actionName: 'Atualizar indicadores',
      actionDescription: 'Rotina diaria',
      status: 'FAILED',
      executedAt: new Date('2026-06-15T12:00:00.000Z'),
      error: `Falha ${'x'.repeat(1000)}`,
    });
    await flushPromises();

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { recebeNotificacaoAcoesAgendadas: true },
      select: { id: true },
    });
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'scheduled-action.failed',
        title: 'Falha ao executar acao agendada',
        message: expect.stringContaining('Resumo do erro: Falha '),
        recipients: { create: [{ userId: 1 }, { userId: 2 }] },
      }),
      include: { recipients: true },
    });
  });

  it('does not create scheduled action notifications when there are no opted-in users', async () => {
    const { service, prisma } = makeService({ users: [] });

    await expect(
      service.notifyScheduledActionResult({
        actionType: 'code-job',
        actionName: 'Backup',
        status: 'SUCCESS',
      }),
    ).resolves.toBeNull();

    expect(prisma.notification.create).not.toHaveBeenCalled();
  });
});
