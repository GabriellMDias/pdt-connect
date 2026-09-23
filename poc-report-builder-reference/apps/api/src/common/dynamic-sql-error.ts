import {
  BadRequestException,
  HttpException,
  RequestTimeoutException,
  ServiceUnavailableException
} from "@nestjs/common";
import { technicalErrorMessage } from "./redact-sensitive";

export function toDynamicSqlHttpException(error: unknown, operation = "executar a SQL"): HttpException {
  if (error instanceof HttpException) {
    return error;
  }

  const code = readErrorCode(error);
  const technicalMessage = technicalErrorMessage(error);

  if (code === "57014" || /statement timeout|canceling statement due to statement timeout/i.test(technicalMessage)) {
    return new RequestTimeoutException(`Tempo limite excedido ao ${operation}.`);
  }

  if (
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT" ||
    code === "28P01" ||
    /password authentication failed|connect ETIMEDOUT|getaddrinfo|ECONNREFUSED/i.test(technicalMessage)
  ) {
    return new ServiceUnavailableException("Não foi possível conectar ao banco PostgreSQL informado.");
  }

  if (code === "42601") {
    return new BadRequestException("SQL inválida. Verifique a sintaxe da consulta.");
  }

  if (code === "22P02" || code === "42804") {
    return new BadRequestException(
      "O PostgreSQL rejeitou um valor por incompatibilidade de tipo. Revise os valores dos parâmetros."
    );
  }

  if (code === "22007" || code === "22008") {
    return new BadRequestException(
      "O PostgreSQL rejeitou um valor de data ou hora. Revise os valores dos parâmetros."
    );
  }

  const publicMessage = sanitizePostgresMessage(technicalMessage);
  return new BadRequestException(
    publicMessage
      ? `Erro retornado pelo PostgreSQL ao ${operation}: ${publicMessage}`
      : `O PostgreSQL retornou um erro ao ${operation}.`
  );
}

function readErrorCode(error: unknown): string | undefined {
  return error && typeof error === "object" && "code" in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

function sanitizePostgresMessage(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 240);
}
