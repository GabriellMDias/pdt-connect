import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "../guards/jwt-auth.guard";
import { IntegrationClientService } from "./integration-client.service";

export interface IntegrationRequest extends Request {
  integrationClientId: string;
  user: { id: number };
}

@Injectable()
export class IntegrationClientGuard implements CanActivate {
  constructor(private readonly clients: IntegrationClientService) {}

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<IntegrationRequest>();
    req.integrationClientId = this.clients.authenticate(
      req.headers["x-pdt-client-id"],
      req.headers["x-pdt-client-secret"],
    );
    return true;
  }
}

// O fluxo novo não aceita o fallback legado de JWT por query string.
@Injectable()
export class IntegrationUserGuard extends JwtAuthGuard {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    if (!/^Bearer \S+$/i.test(req.headers.authorization ?? "")) {
      throw new UnauthorizedException();
    }
    return super.canActivate(context);
  }
}
