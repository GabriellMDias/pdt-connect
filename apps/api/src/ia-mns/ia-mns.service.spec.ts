import { ServiceUnavailableException } from "@nestjs/common";
import { IntegrationClientService } from "src/auth/integrations/integration-client.service";
import { ParametersService } from "src/config/parameters/parameters.service";
import { IaMnsService, exactOrigin } from "./ia-mns.service";

describe("Tela IA-MNS", () => {
  const configured: Record<string, string> = {
    IA_MNS_URL: "https://ia.example.test",
    IA_MNS_CLIENT_ID: "ia-mns",
    IA_MNS_REDIRECT_URI: "https://ia.example.test/api/identity/pdt/callback",
  };
  const service = (
    values: Record<string, string | undefined>,
    registered = true,
  ) =>
    new IaMnsService(
      {
        getRawEffectiveByCode: async (code: string) => {
          if (values[code] === undefined) throw new Error("not found");
          return { value: values[code] };
        },
      } as unknown as ParametersService,
      {
        isRegistered: () => registered,
      } as unknown as IntegrationClientService,
    );

  it("entrega a superfície embutida e o cliente fixo dos parâmetros", async () => {
    await expect(service(configured).host()).resolves.toEqual({
      origin: "https://ia.example.test",
      embedUrl: "https://ia.example.test/embed/pdt",
      clientId: "ia-mns",
      redirectUri: "https://ia.example.test/api/identity/pdt/callback",
    });
  });

  it.each([
    { ...configured, IA_MNS_URL: "" },
    { ...configured, IA_MNS_URL: undefined },
    { ...configured, IA_MNS_URL: "http://ia.example.test" },
    { ...configured, IA_MNS_URL: "https://ia.example.test/" },
    { ...configured, IA_MNS_CLIENT_ID: " " },
    { ...configured, IA_MNS_REDIRECT_URI: "" },
  ])("falha fechada sem configuração válida: %o", async (values) => {
    await expect(service(values).host()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it("recusa cliente ou callback fora de PDT_IDENTITY_CLIENTS", async () => {
    await expect(service(configured, false).host()).rejects.toThrow(
      "PDT_IDENTITY_CLIENTS",
    );
  });

  it("aceita HTTPS ou HTTP somente em loopback", () => {
    expect(exactOrigin("https://ia.example.test:8443")).toBe(
      "https://ia.example.test:8443",
    );
    expect(exactOrigin("http://127.0.0.1:5173")).toBe("http://127.0.0.1:5173");
    expect(exactOrigin("http://localhost:5173")).toBe("http://localhost:5173");
    for (const value of [
      "http://ia.example.test",
      "https://user@ia.example.test",
      "https://ia.example.test/embed",
      "javascript:alert(1)",
      "",
    ])
      expect(exactOrigin(value)).toBeNull();
  });
});
