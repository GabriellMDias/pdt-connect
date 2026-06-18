import { Injectable } from '@nestjs/common';
import { Prisma, SpedRuleAuditAction } from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { toPrismaJson } from './configurable-rules/sped-rule-checksum';

type SpedRuleAuditClient = Pick<
  Prisma.TransactionClient | PrismaService,
  'spedRuleAuditLog'
>;

type RecordAuditArgs = {
  ruleId: number;
  ruleVersionId?: number | null;
  action: SpedRuleAuditAction;
  before?: unknown;
  after?: unknown;
  reason?: string;
  userId?: number | null;
};

@Injectable()
export class SpedRuleAuditService {
  async record(client: SpedRuleAuditClient, args: RecordAuditArgs) {
    await client.spedRuleAuditLog.create({
      data: {
        ruleId: args.ruleId,
        ruleVersionId: args.ruleVersionId ?? null,
        action: args.action,
        before: args.before === undefined ? undefined : toPrismaJson(args.before),
        after: args.after === undefined ? undefined : toPrismaJson(args.after),
        reason: args.reason?.trim() || null,
        userId: args.userId ?? null,
      },
    });
  }
}
