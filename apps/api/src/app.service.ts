import { Injectable } from '@nestjs/common';
import { PrismaService } from './db/prisma/prisma.service';

const READINESS_DEADLINE_MS = 500;

@Injectable()
export class AppService {
  private readiness?: Promise<boolean>;

  constructor(private readonly prisma: PrismaService) {}

  isReady(): Promise<boolean> {
    if (this.readiness) return this.readiness;

    const query = this.prisma.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    );
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), READINESS_DEADLINE_MS);
    });
    this.readiness = Promise.race([query, deadline]);
    // Keep sharing the failed result until the query settles, including after
    // the deadline. Probes cannot queue additional work behind a stalled query.
    void query.then(() => {
      clearTimeout(timer);
      this.readiness = undefined;
    });
    return this.readiness;
  }
}
