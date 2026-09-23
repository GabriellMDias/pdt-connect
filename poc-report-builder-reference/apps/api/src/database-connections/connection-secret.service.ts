import { Injectable } from "@nestjs/common";

@Injectable()
export class ConnectionSecretService {
  /**
   * Requisito de produção: substituir este passthrough por criptografia autenticada
   * apoiada por KMS/Vault, persistindo somente ciphertext e metadados da chave.
   */
  protectForStorage(plainTextPassword: string): string {
    return plainTextPassword;
  }

  /**
   * Requisito de produção: descriptografar somente ao abrir a conexão PostgreSQL
   * e nunca expor o texto puro por DTOs ou logs.
   */
  revealForConnection(storedPassword: string): string {
    return storedPassword;
  }

  isSet(storedPassword: string): boolean {
    return storedPassword.length > 0;
  }

  maskedValue(storedPassword: string): string | undefined {
    return this.isSet(storedPassword) ? "********" : undefined;
  }
}
