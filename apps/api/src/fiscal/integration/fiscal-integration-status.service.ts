import { BadRequestException, Injectable } from '@nestjs/common';
import { PgService } from 'src/db/pg/pg.service';

export type FiscalIntegrationDayStatus = {
  date: string;
  fiscal: boolean;
};

export type FiscalIntegrationRangeValidation = {
  status: 'OK' | 'ERROR';
  missingDates: string[];
  notFinalizedDates: string[];
};

@Injectable()
export class FiscalIntegrationStatusService {
  constructor(private readonly pg: PgService) {}

  async getFiscalIntegrationStatusByDateRange(
    initialDate: string,
    finalDate: string,
  ): Promise<FiscalIntegrationDayStatus[]> {
    const result = await this.pg.query<FiscalIntegrationDayStatus>(
      `
        SELECT
          to_char(data::date, 'YYYY-MM-DD') AS "date",
          bool_and(COALESCE(fiscal, false)) AS "fiscal"
        FROM contabilidade.integracao
        WHERE data::date BETWEEN $1::date AND $2::date
        GROUP BY data::date
        ORDER BY data::date;
      `,
      [initialDate, finalDate],
    );

    return result.rows.map((row) => ({
      date: row.date,
      fiscal: Boolean(row.fiscal),
    }));
  }

  async validateFiscalIntegrationFinalizedForDateRange(
    initialDate: string,
    finalDate: string,
    expectedDates = this.buildExpectedDates(initialDate, finalDate),
  ): Promise<FiscalIntegrationRangeValidation> {
    const rows = await this.getFiscalIntegrationStatusByDateRange(
      initialDate,
      finalDate,
    );
    const byDate = new Map(rows.map((row) => [row.date, row.fiscal]));
    const missingDates = expectedDates.filter((date) => !byDate.has(date));
    const notFinalizedDates = expectedDates.filter(
      (date) => byDate.has(date) && byDate.get(date) !== true,
    );

    return {
      status:
        missingDates.length === 0 && notFinalizedDates.length === 0
          ? 'OK'
          : 'ERROR',
      missingDates,
      notFinalizedDates,
    };
  }

  async assertFiscalIntegrationOpenForDate(date: string): Promise<void> {
    const normalizedDate = this.normalizeDateOnly(date);
    const rows = await this.getFiscalIntegrationStatusByDateRange(
      normalizedDate,
      normalizedDate,
    );

    if (rows.some((row) => row.fiscal === true)) {
      throw new BadRequestException(
        `A integração contábil fiscal do dia ${this.formatDateBR(normalizedDate)} já foi encerrada!`,
      );
    }
  }

  private buildExpectedDates(initialDate: string, finalDate: string): string[] {
    const start = this.parseDateOnly(initialDate);
    const end = this.parseDateOnly(finalDate);
    if (start.getTime() > end.getTime()) {
      throw new BadRequestException(
        'initialDate nao pode ser maior que finalDate.',
      );
    }

    const dates: string[] = [];
    const current = new Date(start);
    while (current.getTime() <= end.getTime()) {
      dates.push(this.dateString(
        current.getUTCFullYear(),
        current.getUTCMonth() + 1,
        current.getUTCDate(),
      ));
      current.setUTCDate(current.getUTCDate() + 1);
    }

    return dates;
  }

  private normalizeDateOnly(value: string): string {
    const parsed = this.parseDateOnly(value);
    return this.dateString(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth() + 1,
      parsed.getUTCDate(),
    );
  }

  private parseDateOnly(value: string): Date {
    const datePart = String(value).slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
    if (!match) {
      throw new BadRequestException('Data deve estar no formato YYYY-MM-DD.');
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException('Data invalida.');
    }

    return parsed;
  }

  private formatDateBR(date: string): string {
    const [year, month, day] = date.split('-');
    return `${day}/${month}/${year}`;
  }

  private dateString(year: number, month: number, day: number) {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
}
