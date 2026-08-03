import { GUARDS_METADATA } from "@nestjs/common/constants";
import { DeviceAuthGuard } from "./device-auth.guard";
import { MobileDeviceController } from "./mobile-device.controller";

describe("MobileDeviceController", () => {
  it("protege a atualizacao de metadados com a autenticacao do dispositivo", () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      MobileDeviceController.prototype.updateCurrentDevice,
    ) as unknown[];

    expect(guards).toContain(DeviceAuthGuard);
  });

  it("usa somente o principal autenticado para escolher o dispositivo", async () => {
    const service = {
      updateOwnMetadata: jest.fn().mockResolvedValue({
        name: "Coletor 1",
        updatedAt: "2026-07-28T12:00:00.000Z",
        changed: true,
      }),
    };
    const controller = new MobileDeviceController(service as any);
    const principal = {
      type: "device",
      deviceId: "5fc7244a-a902-4b44-86bd-74548841db9b",
    };
    const dto = { name: "Coletor 1" };

    await controller.updateCurrentDevice({ user: principal }, dto);

    expect(service.updateOwnMetadata).toHaveBeenCalledWith(principal, dto);
  });
});
