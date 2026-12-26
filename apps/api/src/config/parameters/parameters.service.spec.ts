import { BadRequestException } from "@nestjs/common";
import { ParametersService } from "./parameters.service";

function weatherDefinition() {
  return {
    id: 1,
    code: "WEATHER_API_KEY",
    description: "WeatherAPI - API Key",
    type: "STRING",
    scope: "GLOBAL",
    groupId: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    group: { id: 1, code: "weather", name: "Clima", description: null },
    values: [
      {
        id: 1,
        definitionId: 1,
        storeId: null,
        tenantKey: "GLOBAL",
        value: "secret-weather-key",
      },
    ],
  };
}

describe("ParametersService store selection", () => {
  it.each([0, -1, 1.5, NaN, Infinity, 2147483648, "1", false])(
    "rejects invalid store %p before accessing data even outside HTTP",
    async (storeId) => {
      const service = new ParametersService({} as never);
      await expect(service.patchValue("SYN_TEXT", {
        storeId: storeId as number, value: "synthetic",
      })).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});

describe("ParametersService secrets", () => {
  it("mascara WEATHER_API_KEY nas respostas administrativas", async () => {
    const prisma = {
      parameterDefinition: {
        findMany: jest.fn().mockResolvedValue([weatherDefinition()]),
      },
    };
    const service = new ParametersService(prisma as never);
    await expect(service.listAll()).resolves.toEqual([
      expect.objectContaining({
        code: "WEATHER_API_KEY",
        value: "********",
      }),
    ]);
  });

  it("mantém a chave real disponível somente pela leitura interna raw", async () => {
    const prisma = {
      parameterDefinition: {
        findUnique: jest.fn().mockResolvedValue(weatherDefinition()),
      },
    };
    const service = new ParametersService(prisma as never);
    await expect(
      service.getRawEffectiveByCode<string>("WEATHER_API_KEY"),
    ).resolves.toMatchObject({ value: "secret-weather-key" });
    await expect(
      service.getEffectiveByCode<string>("WEATHER_API_KEY"),
    ).resolves.toMatchObject({ value: "********" });
  });
});
