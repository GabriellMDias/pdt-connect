import { ServiceUnavailableException } from "@nestjs/common";
import { DisplayWeatherService } from "./display-weather.service";

const PILAR = { city: "Pilar do Sul", state: "SP", cityCode: 3537907 };
const SOROCABA = { city: "Sorocaba", state: "SP", cityCode: 3552205 };

function weather(city = "Pilar do Sul") {
  return {
    city,
    region: "Sao Paulo",
    temperatureC: 24,
    condition: "Céu limpo",
    conditionCode: 1000,
    isDay: true,
    observedAt: new Date(),
    fetchedAt: new Date(),
  };
}

function context(configValues: Record<string, unknown> = {}) {
  const prisma = { display: { findFirst: jest.fn() } };
  const provider = { getCurrent: jest.fn() };
  const config = {
    get: jest.fn((key: string) => configValues[key]),
  };
  const service = new DisplayWeatherService(
    prisma as never,
    provider as never,
    config as never,
  );
  return { service, prisma, provider };
}

describe("DisplayWeatherService", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-09-06T12:00:00.000Z"));
  });

  afterEach(() => jest.useRealTimers());

  it("retorna consulta válida do provider", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockResolvedValue(weather());
    await expect(service.getForLocation(PILAR)).resolves.toMatchObject({
      locationKey: "SP:3537907",
      source: "PROVIDER",
    });
  });

  it("reutiliza cache ainda válido", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockImplementation(async () => weather());
    await service.getForLocation(PILAR);
    await expect(service.getForLocation(PILAR)).resolves.toMatchObject({
      source: "CACHE",
    });
    expect(provider.getCurrent).toHaveBeenCalledTimes(1);
  });

  it("revalida cache expirado", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockImplementation(async () => weather());
    await service.getForLocation(PILAR);
    jest.advanceTimersByTime(15 * 60_000 + 1);
    await service.getForLocation(PILAR);
    expect(provider.getCurrent).toHaveBeenCalledTimes(2);
  });

  it("duas TVs na mesma cidade compartilham o cache", async () => {
    const { service, prisma, provider } = context();
    prisma.display.findFirst.mockResolvedValue({
      locationState: PILAR.state,
      locationCityCode: PILAR.cityCode,
      locationCityName: PILAR.city,
    });
    provider.getCurrent.mockResolvedValue(weather());
    await service.getForDisplay({
      type: "display",
      displayId: "10000000-0000-4000-8000-000000000001",
      deviceId: "30000000-0000-4000-8000-000000000001",
      deviceIdentifier: "20000000-0000-4000-8000-000000000001",
      credentialVersion: 1,
    });
    await service.getForDisplay({
      type: "display",
      displayId: "10000000-0000-4000-8000-000000000002",
      deviceId: "30000000-0000-4000-8000-000000000002",
      deviceIdentifier: "20000000-0000-4000-8000-000000000002",
      credentialVersion: 1,
    });
    expect(provider.getCurrent).toHaveBeenCalledTimes(1);
  });

  it("deduplica requisições simultâneas da mesma localização", async () => {
    const { service, provider } = context();
    let release!: (value: ReturnType<typeof weather>) => void;
    provider.getCurrent.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const first = service.getForLocation(PILAR);
    const second = service.getForLocation(PILAR);
    release(weather());
    await Promise.all([first, second]);
    expect(provider.getCurrent).toHaveBeenCalledTimes(1);
  });

  it("mantém caches independentes para cidades diferentes", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockImplementation(async (location) =>
      weather(location.city),
    );
    await service.getForLocation(PILAR);
    await service.getForLocation(SOROCABA);
    expect(provider.getCurrent).toHaveBeenCalledTimes(2);
  });

  it("mudança de cidade gera nova chave e nova consulta", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockImplementation(async (location) =>
      weather(location.city),
    );
    const first = await service.getForLocation(PILAR);
    const changed = await service.getForLocation(SOROCABA);
    expect(first.locationKey).not.toBe(changed.locationKey);
    expect(changed.weather.city).toBe("Sorocaba");
  });

  it("usa cache stale aceitável quando a WeatherAPI falha", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockResolvedValueOnce(weather());
    await service.getForLocation(PILAR);
    jest.advanceTimersByTime(15 * 60_000 + 1);
    provider.getCurrent.mockRejectedValueOnce(
      new ServiceUnavailableException(),
    );
    await expect(service.getForLocation(PILAR)).resolves.toMatchObject({
      source: "STALE_CACHE",
    });
  });

  it("não usa cache com mais de duas horas quando provider falha", async () => {
    const { service, provider } = context();
    provider.getCurrent.mockResolvedValueOnce(weather());
    await service.getForLocation(PILAR);
    jest.advanceTimersByTime(2 * 60 * 60_000 + 1);
    provider.getCurrent.mockRejectedValueOnce(
      new ServiceUnavailableException(),
    );
    await expect(service.getForLocation(PILAR)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
