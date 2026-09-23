import { ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
export declare class PrismaClientExceptionFilter extends BaseExceptionFilter {
    private getUniqueConstraintMessage;
    catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void;
}
