import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { PrismaService } from "src/db/prisma/prisma.service";
import {
  DEVICE_SYNC_SCOPES,
  DeviceAccessTokenPayload,
  DeviceSyncPrincipal,
} from "./device-auth.types";

@Injectable()
export class DeviceJwtStrategy extends PassportStrategy(
  Strategy,
  "device-jwt",
) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret =
      configService.get<string>("MOBILE_DEVICE_JWT_SECRET") ??
      configService.get<string>("JWT_SECRET");
    if (!secret) {
      throw new Error(
        "MOBILE_DEVICE_JWT_SECRET ou JWT_SECRET deve estar configurado.",
      );
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: secret,
    });
  }

  async validate(
    payload: DeviceAccessTokenPayload,
  ): Promise<DeviceSyncPrincipal> {
    if (
      payload.typ !== "device" ||
      !payload.deviceId ||
      !Array.isArray(payload.scopes) ||
      !DEVICE_SYNC_SCOPES.every((scope) => payload.scopes.includes(scope))
    ) {
      throw new UnauthorizedException("Token de dispositivo inválido.");
    }

    const device = await this.prisma.mobileDevice.findUnique({
      where: { id: payload.deviceId },
      include: { stores: { select: { storeId: true } } },
    });

    if (
      !device ||
      device.status !== "ACTIVE" ||
      device.tokenVersion !== payload.tokenVersion ||
      device.installationId !== payload.installationId
    ) {
      throw new UnauthorizedException(
        "Dispositivo revogado ou credencial desatualizada.",
      );
    }

    return {
      type: "device",
      deviceId: device.id,
      installationId: device.installationId,
      tokenVersion: device.tokenVersion,
      authorizationRevision: device.authorizationRevision,
      scopes: payload.scopes,
      storeIds: device.stores.map((entry) => entry.storeId),
    };
  }
}
