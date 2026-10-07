import { ConfigService } from "@nestjs/config";
import {
  IntegrationClientService,
  hashCredential,
} from "./integration-client.service";

describe("Registro fechado de consumidores", () => {
  const secret = "test-only-client-secret-with-at-least-32-characters";
  const good = {
    id: "ia-mns",
    name: "IA-MNS",
    secretSha256: hashCredential(secret),
    redirectUris: ["https://ia.example.test/callback"],
  };
  const service = (raw?: string, issuer = "https://pdt.example.test") =>
    new IntegrationClientService({
      get: (key: string) => (key === "PDT_IDENTITY_CLIENTS" ? raw : issuer),
    } as ConfigService);

  it("fica desabilitado sem configuração e nega todo consumidor", () => {
    const instance = service();
    expect(instance.enabled).toBe(false);
    expect(() => instance.authenticate("ia-mns", secret)).toThrow(
      "Cliente de integração inválido",
    );
  });

  it.each([
    "invalid-json",
    "{}",
    JSON.stringify([{ ...good, secretSha256: secret }]),
    JSON.stringify([good, good]),
    JSON.stringify([{ ...good, redirectUris: ["http://ia.example.test"] }]),
    JSON.stringify([
      { ...good, redirectUris: ["https://user:password@ia.example.test"] },
    ]),
    JSON.stringify([
      { ...good, redirectUris: ["https://ia.example.test/#callback"] },
    ]),
    JSON.stringify([{ ...good, id: 123 }]),
    JSON.stringify([{ ...good, name: "" }]),
  ])("falha fechada e sem expor configuração: %s", (raw) => {
    expect(() => service(raw)).toThrow(
      "Configuração PDT_IDENTITY_CLIENTS/PDT_IDENTITY_ISSUER inválida.",
    );
  });

  it("exige issuer HTTPS quando ativado", () => {
    expect(() => service(JSON.stringify([good]), "")).toThrow("Configuração");
    expect(() =>
      service(JSON.stringify([good]), "http://pdt.example.test"),
    ).toThrow("Configuração");
  });

  it("reconhece somente consumidor e callback cadastrados, literalmente", () => {
    const instance = service(JSON.stringify([good]));
    expect(
      instance.isRegistered("ia-mns", "https://ia.example.test/callback"),
    ).toBe(true);
    expect(
      instance.isRegistered("ia-mns", "https://ia.example.test/callback/"),
    ).toBe(false);
    expect(
      instance.isRegistered("other", "https://ia.example.test/callback"),
    ).toBe(false);
    expect(
      service().isRegistered("ia-mns", "https://ia.example.test/callback"),
    ).toBe(false);
  });

  it("autentica somente chave do consumidor correto", () => {
    const instance = service(JSON.stringify([good]));
    expect(instance.authenticate("ia-mns", secret)).toBe("ia-mns");
    for (const value of [
      undefined,
      "",
      "short",
      "x".repeat(300),
      ["header-array"],
      "x".repeat(43),
    ]) {
      expect(() => instance.authenticate("ia-mns", value)).toThrow(
        "Cliente de integração inválido",
      );
    }
    expect(() => instance.authenticate("unknown", secret)).toThrow(
      "Cliente de integração inválido",
    );
  });
});
