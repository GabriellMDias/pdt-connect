import { UnauthorizedException } from "@nestjs/common";
import { DeviceJwtStrategy } from "./device-jwt.strategy";

describe("DeviceJwtStrategy", () => {
  const payload = {
    typ: "device" as const,
    sub: "5fc7244a-a902-4b44-86bd-74548841db9b",
    deviceId: "5fc7244a-a902-4b44-86bd-74548841db9b",
    installationId: "118fcaf8-49ab-451e-9a3f-af38f35ae24e",
    tokenVersion: 3,
    scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"] as const,
  };
  let prisma: any;
  let strategy: DeviceJwtStrategy;

  beforeEach(() => {
    prisma = { mobileDevice: { findUnique: jest.fn() } };
    strategy = new DeviceJwtStrategy(
      { get: jest.fn().mockReturnValue("device-jwt-secret") } as any,
      prisma,
    );
  });

  it("aceita somente dispositivo ativo e carrega o escopo de lojas atual", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue({
      id: payload.deviceId,
      installationId: payload.installationId,
      status: "ACTIVE",
      tokenVersion: 3,
      authorizationRevision: 7,
      stores: [{ storeId: 1 }, { storeId: 2 }],
    });

    const principal = await strategy.validate({
      ...payload,
      scopes: [...payload.scopes],
    });

    expect(principal.type).toBe("device");
    expect(principal.authorizationRevision).toBe(7);
    expect(principal.storeIds).toEqual([1, 2]);
  });

  it("nega token sem todos os escopos de sincronizacao", async () => {
    await expect(
      strategy.validate({ ...payload, scopes: ["mobile:sync"] }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.mobileDevice.findUnique).not.toHaveBeenCalled();
  });

  it("nega JWT de usuario comum no fluxo autenticado por dispositivo", async () => {
    await expect(
      strategy.validate({
        ...payload,
        typ: "user",
        scopes: [...payload.scopes],
      } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.mobileDevice.findUnique).not.toHaveBeenCalled();
  });

  it.each(["REVOKED", "BLOCKED"])("nega dispositivo %s", async (status) => {
    prisma.mobileDevice.findUnique.mockResolvedValue({
      id: payload.deviceId,
      installationId: payload.installationId,
      status,
      tokenVersion: 3,
      authorizationRevision: 7,
      stores: [],
    });

    await expect(
      strategy.validate({ ...payload, scopes: [...payload.scopes] }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("nega token antigo depois de incrementar tokenVersion", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue({
      id: payload.deviceId,
      installationId: payload.installationId,
      status: "ACTIVE",
      tokenVersion: 4,
      authorizationRevision: 7,
      stores: [],
    });

    await expect(
      strategy.validate({ ...payload, scopes: [...payload.scopes] }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
