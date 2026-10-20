import {
  CallHandler,
  ExecutionContext,
  Global,
  Injectable,
  Module,
  NestInterceptor,
} from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { SSE_METADATA } from "@nestjs/common/constants";
import { defer, lastValueFrom } from "rxjs";
import { BackupCoordinationService } from "./backup-coordination.service";

@Injectable()
export class BackupCoordinationInterceptor implements NestInterceptor {
  constructor(private readonly coordination: BackupCoordinationService) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    // Notification SSE is read-only and intentionally never completes.
    if (Reflect.getMetadata(SSE_METADATA, context.getHandler()))
      return next.handle();
    // The promise keeps the lease until the handler REALLY settles, even if the client disconnects.
    // This outer interceptor also covers Multer uploads and GETs which populate persistent caches.
    return defer(() =>
      this.coordination.withShared(() =>
        lastValueFrom(next.handle(), { defaultValue: undefined }),
      ),
    );
  }
}

@Global()
@Module({
  providers: [
    BackupCoordinationService,
    { provide: APP_INTERCEPTOR, useClass: BackupCoordinationInterceptor },
  ],
  exports: [BackupCoordinationService],
})
export class BackupCoordinationModule {}
