import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Request, Response } from "express";
import { redactSensitive, technicalErrorStack } from "./redact-sensitive";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;
    const message =
      status >= 500
        ? "Ocorreu um erro interno ao processar a solicitacao."
        : this.resolveMessage(exception, exceptionResponse);

    if (status >= 500) {
      const technicalMessage = exception instanceof Error ? exception.message : String(exception);
      this.logger.error(
        `${request.method} ${request.url}: ${redactSensitive(technicalMessage)}`,
        technicalErrorStack(exception)
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      error: status >= 500 ? "Internal Server Error" : this.resolveError(exceptionResponse),
      timestamp: new Date().toISOString(),
      path: request.url
    });
  }

  private resolveMessage(exception: unknown, exceptionResponse: unknown): string | string[] {
    if (exceptionResponse && typeof exceptionResponse === "object" && "message" in exceptionResponse) {
      const message = (exceptionResponse as { message: string | string[] }).message;
      return message;
    }

    if (exception instanceof Error) {
      return exception.message;
    }

    return "Unexpected error";
  }

  private resolveError(exceptionResponse: unknown): string {
    if (exceptionResponse && typeof exceptionResponse === "object" && "error" in exceptionResponse) {
      return String((exceptionResponse as { error: unknown }).error);
    }

    return "Request failed";
  }

}
