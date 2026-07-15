import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

type RateBucket = { count: number; resetAt: number };

@Injectable()
export class DeviceRegistrationRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, RateBucket>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(config: ConfigService) {
    this.limit = this.readPositiveInt(
      config.get<string>("MOBILE_DEVICE_REGISTRATION_RATE_LIMIT"),
      5,
    );
    this.windowMs =
      this.readPositiveInt(
        config.get<string>("MOBILE_DEVICE_REGISTRATION_WINDOW_SECONDS"),
        900,
      ) * 1000;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      ip?: string;
      socket?: { remoteAddress?: string };
      body?: { installationId?: string };
    }>();
    const ip = request.ip ?? request.socket?.remoteAddress ?? "unknown";
    const installationId = request.body?.installationId ?? "invalid";
    const now = Date.now();
    const keys = [`ip:${ip}`, `installation:${installationId}`];

    for (const key of keys) {
      const current = this.buckets.get(key);
      if (current && current.resetAt > now && current.count >= this.limit) {
        throw new HttpException(
          "Muitas tentativas de registro deste dispositivo. Tente novamente mais tarde.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    for (const key of keys) {
      const current = this.buckets.get(key);
      if (!current || current.resetAt <= now) {
        this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      } else {
        current.count += 1;
      }
    }
    this.prune(now);
    return true;
  }

  private readPositiveInt(raw: string | undefined, fallback: number): number {
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }

  private prune(now: number): void {
    if (this.buckets.size < 1000) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}
