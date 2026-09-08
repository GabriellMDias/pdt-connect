import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { DisplayService } from "./display.service";

@Injectable()
export class DisplayAuthGuard implements CanActivate {
  constructor(private readonly displayService: DisplayService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      display?: unknown;
    }>();
    const authorization = request.headers.authorization?.trim() ?? "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      throw new UnauthorizedException({
        code: "display_credential_missing",
        message: "Credencial do Display nao informada.",
      });
    }

    request.display = await this.displayService.authenticateDeviceCredential(
      match[1],
    );
    return true;
  }
}
