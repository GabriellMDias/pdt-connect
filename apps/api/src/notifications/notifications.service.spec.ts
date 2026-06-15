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
      user: {
        findMany: jest.fn().mockResolvedValue(users),
      },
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
