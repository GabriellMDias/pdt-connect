import {
  BadGatewayException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { of, throwError } from "rxjs";
import { WeatherApiProvider } from "./weatherapi.provider";

const LOCATION = { city: "Pilar do Sul", state: "SP", cityCode: 3537907 };

function validResponse() {
  return of({
    status: 200,
    data: {
      location: { name: "Pilar do Sul", region: "Sao Paulo" },
      current: {
        temp_c: 24.4,
        is_day: 1,
        last_updated_epoch: 1_788_696_000,
        condition: { text: "Céu limpo", code: 1000 },
      },
    },
  });
}

function context(parameterValue: unknown = "weather-secret") {
  const parameters = {
    getRawEffectiveByCode: jest.fn().mockResolvedValue({
      code: "WEATHER_API_KEY",
      value: parameterValue,
    }),
  };
  const http = { get: jest.fn() };
  const config = { get: jest.fn() };
  const provider = new WeatherApiProvider(
    parameters as never,
    http as never,
    config as never,
  );
  return { provider, parameters, http };
}

describe("WeatherApiProvider", () => {
  it("lê a API Key raw do sistema de parâmetros e consulta a localização", async () => {
    const { provider, parameters, http } = context();
    http.get.mockReturnValue(validResponse());

    await expect(provider.getCurrent(LOCATION)).resolves.toMatchObject({
      city: "Pilar do Sul",
      temperatureC: 24.4,
      conditionCode: 1000,
      isDay: true,
    });
    expect(parameters.getRawEffectiveByCode).toHaveBeenCalledWith(
      "WEATHER_API_KEY",
    );
    expect(http.get).toHaveBeenCalledWith(
      "https://api.weatherapi.com/v1/current.json",
      expect.objectContaining({
        params: {
          key: "weather-secret",
          q: "Pilar do Sul, SP, Brazil",
          lang: "pt",
          aqi: "no",
        },
      }),
    );
  });

  it("trata API Key ausente sem chamar o provider", async () => {
    const { provider, http } = context("");
    await expect(provider.getCurrent(LOCATION)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(http.get).not.toHaveBeenCalled();
  });

  it("trata API Key inválida sem expor o valor", async () => {
    const { provider, http } = context("do-not-expose");
    http.get.mockReturnValue(
      of({ status: 403, data: { error: { code: 2006 } } }),
    );
    await expect(provider.getCurrent(LOCATION)).rejects.toMatchObject({
      response: expect.objectContaining({ code: "weather_api_key_invalid" }),
    });
  });

  it("trata indisponibilidade externa isoladamente", async () => {
    const { provider, http } = context();
    http.get.mockReturnValue(throwError(() => new Error("network")));
    await expect(provider.getCurrent(LOCATION)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it("rejeita resposta inválida", async () => {
    const { provider, http } = context();
    http.get.mockReturnValue(
      of({ status: 200, data: { location: {}, current: {} } }),
    );
    await expect(provider.getCurrent(LOCATION)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});
