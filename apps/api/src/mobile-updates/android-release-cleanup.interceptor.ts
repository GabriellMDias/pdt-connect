import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import type { Request } from "express";
import { catchError, Observable } from "rxjs";
import { MobileUpdatesStorage } from "./mobile-updates.storage";

@Injectable()
export class AndroidReleaseCleanupInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AndroidReleaseCleanupInterceptor.name);

  constructor(private readonly storage: MobileUpdatesStorage) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // Multer has written the file, but validation can still reject the DTO
    // before the controller runs. A successful upload moves the file itself.
    const { file } = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      catchError(async (error: unknown) => {
        try {
          await this.storage.deleteTempUpload(file);
        } catch {
          this.logger.warn(
            "Falha ao remover a APK temporária após rejeição do upload.",
          );
        }
        throw error;
      }),
    );
  }
}
