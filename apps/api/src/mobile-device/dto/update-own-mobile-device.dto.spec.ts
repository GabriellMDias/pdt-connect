import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import {
  MOBILE_DEVICE_NAME_MAX_LENGTH,
  UpdateOwnMobileDeviceDto,
} from "./update-own-mobile-device.dto";

describe("UpdateOwnMobileDeviceDto", () => {
  it("aplica trim e remove campos que nao pertencem ao contrato", async () => {
    const dto = plainToInstance(UpdateOwnMobileDeviceDto, {
      name: "  Coletor 1  ",
      deviceId: "outro-dispositivo",
      storeIds: [999],
      tokenVersion: 999,
    });

    const errors = await validate(dto, { whitelist: true });

    expect(errors).toEqual([]);
    expect(dto.name).toBe("Coletor 1");
    expect(dto).not.toHaveProperty("deviceId");
    expect(dto).not.toHaveProperty("storeIds");
    expect(dto).not.toHaveProperty("tokenVersion");
  });

  it.each([
    ["nome vazio", "   "],
    ["nome acima do limite", "A".repeat(MOBILE_DEVICE_NAME_MAX_LENGTH + 1)],
    ["caractere de controle", "Coletor\u0000inválido"],
  ])("rejeita %s", async (_scenario, name) => {
    const dto = plainToInstance(UpdateOwnMobileDeviceDto, { name });

    const errors = await validate(dto, { whitelist: true });

    expect(errors.length).toBeGreaterThan(0);
  });
});
