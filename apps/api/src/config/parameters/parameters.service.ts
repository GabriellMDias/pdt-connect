// src/parameters/parameters.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ParameterScope, ParameterType, type ParameterValue } from "@prisma/client";
import { PrismaService } from "../../db/prisma/prisma.service";
import { UpdateParameterDto } from "./dto/update-parameter.dto";
import { assertStoreId } from "./dto/parameter-store";
import { CONTRACTOR_LIST_ERROR, CONTRACTOR_PARAMETER, isContractorList } from "./contractor-list";
import { parseParameterInteger } from "./parameter-integer";
import { DRY_GOODS_PROVISION, dryGoodsProvisionRate, INVALID_DRY_GOODS_PROVISION } from "./dry-goods-provision";

const SECRET_MASK = "********";
// Códigos exatos do catálogo. Identificadores de cliente e usuário continuam visíveis.
export const SECRET_PARAMETER_CODES: ReadonlySet<string> = new Set([
  "SMTP_PASSWORD",
  "WEATHER_API_KEY",
  "sankhya.password",
  "sankhya.client_secret",
  "sankhya.x-token",
  "backup.gdrive.client_secret",
  "backup.gdrive.refresh_token",
]);

function valueSource(row: ParameterValue) {
  return row.storeId === null ? "GLOBAL" : "STORE";
}

export class InvalidStoredParameterError extends Error {
  constructor(
    readonly source: "GLOBAL" | "STORE",
    readonly code: "parameter_invalid_json" | "parameter_invalid_integer",
    message: string,
  ) {
    super(message);
  }
}

export class InvalidParameterJsonError extends InvalidStoredParameterError {
  constructor(source: "GLOBAL" | "STORE") {
    // O erro original do parser pode conter parte do valor armazenado.
    super(source, "parameter_invalid_json", "JSON inválido no valor armazenado do parâmetro.");
  }
}

function effectiveValue(values: ParameterValue[], storeId?: number) {
  // An old deletion or ID change can leave a key pointing at a different store.
  const override = storeId
    ? values.find(row => row.storeId === storeId && row.tenantKey === `STORE:${storeId}`)
    : undefined;
  return override ?? values.find(row => row.storeId === null && row.tenantKey === "GLOBAL");
}

function assertBinding(value: ParameterValue, storeId: number | null) {
  if (value.storeId !== storeId) {
    throw new ConflictException(
      "O vínculo do parâmetro com a loja está inconsistente. Revise o cadastro antes de salvar.",
    );
  }
}

@Injectable()
export class ParametersService {
  constructor(private readonly prisma: PrismaService) {}

  // Resolve valor efetivo (override da loja > global) com segredos mascarados para API/UI.
  async getEffectiveByCode<T = any>(code: string, storeId?: number) {
    const { def, val } = await this.resolveEffectiveValue(code, storeId);

    return {
      code: def.code,
      type: def.type,
      scope: def.scope,
      value: this.formatValueForResponse(def.code, val, def.type) as T,
      source: valueSource(val),
    };
  }

  // Uso interno do backend quando um servico precisa do valor real.
  async getRawEffectiveByCode<T = any>(code: string, storeId?: number) {
    const { def, val } = await this.resolveEffectiveValue(code, storeId);

    return {
      code: def.code,
      type: def.type,
      scope: def.scope,
      value: this.parseValue(val, def.type) as T,
      source: valueSource(val),
    };
  }

  // Lista definitions + (opcional) effective value p/ uma loja.
  async listAll(storeId?: number) {
    const defs = await this.prisma.parameterDefinition.findMany({
      include: { values: true, group: true },
      orderBy: [{ groupId: "asc" }, { code: "asc" }],
    });

    return defs.map((def) => {
      const chosen = effectiveValue(def.values, storeId);

      const entry = {
        code: def.code,
        description: def.description,
        group: def.group?.code ?? null,
        groupName: def.group?.name ?? null,
        scope: def.scope,
        type: def.type,
        source: chosen ? valueSource(chosen) : null,
      };
      if (!chosen) return { ...entry, value: null };
      try {
        return { ...entry, value: this.formatValueForResponse(def.code, chosen, def.type) };
      } catch (error) {
        if (!(error instanceof InvalidStoredParameterError)) throw error;
        return { ...entry, value: null, valueError: error.code };
      }
    });
  }

  // Edita valor (GLOBAL ou por loja). Sem criar Definition, sem deletar nada.
  async patchValue(code: string, dto: UpdateParameterDto) {
    const storeId = dto.storeId ?? null;
    if (storeId !== null) assertStoreId(storeId);
    const def = await this.prisma.parameterDefinition.findUnique({
      where: { code },
    });
    if (!def) throw new NotFoundException(`Parameter '${code}' not found`);

    const wantsStore = storeId !== null;
    const tenantKey = wantsStore ? `STORE:${storeId}` : "GLOBAL";
    const where = { definitionId_tenantKey: { definitionId: def.id, tenantKey } };

    if (def.scope === ParameterScope.GLOBAL && wantsStore) {
      throw new BadRequestException(
        `'${code}' is GLOBAL-only; do not provide storeId`,
      );
    }
    if (def.scope === ParameterScope.STORE && !wantsStore) {
      throw new BadRequestException(`'${code}' requires storeId`);
    }

    if (
      this.isSecretParameter(def.code) &&
      String(dto.value).trim() === SECRET_MASK
    ) {
      const existing = await this.prisma.parameterValue.findUnique({ where });
      if (!existing) {
        throw new BadRequestException("Informe um valor para este parametro.");
      }
      assertBinding(existing, storeId);

      return {
        code: def.code,
        scope: def.scope,
        type: def.type,
        value: this.formatValueForResponse(def.code, existing, def.type),
        source: valueSource(existing),
      };
    }

    const normalized = this.normalize(dto.value, def.type, def.code);

    const updated = await this.prisma.$transaction(async tx => {
      const row = await tx.parameterValue.upsert({
        where,
        update: { value: normalized },
        create: { definitionId: def.id, tenantKey, storeId, value: normalized },
      });
      // Check the row locked by the upsert. A stale binding rolls back the write.
      assertBinding(row, storeId);
      return row;
    });

    return {
      code: def.code,
      scope: def.scope,
      type: def.type,
      value: this.formatValueForResponse(def.code, updated, def.type),
      source: valueSource(updated),
    };
  }

  private async resolveEffectiveValue(code: string, storeId?: number) {
    const def = await this.prisma.parameterDefinition.findUnique({
      where: { code },
      include: { values: true },
    });
    if (!def) throw new NotFoundException(`Parameter '${code}' not found`);

    const val = effectiveValue(def.values, storeId);
    if (!val) {
      throw new NotFoundException({
        statusCode: 404,
        error: "Not Found",
        code: "parameter_value_not_set",
        message: `No value set for '${code}'`,
      });
    }

    return { def, val };
  }

  private formatValueForResponse(
    code: string,
    row: ParameterValue,
    type: ParameterType,
  ): any {
    if (this.isSecretParameter(code)) {
      return row.value ? SECRET_MASK : "";
    }
    return this.parseValue(row, type);
  }

  private isSecretParameter(code: string): boolean {
    return SECRET_PARAMETER_CODES.has(code);
  }

  // Conversao de saida.
  private parseValue(row: ParameterValue, type: ParameterType): any {
    const raw = row.value;
    switch (type) {
      case "INT": {
        const integer = parseParameterInteger(raw);
        if (integer === null) {
          throw new InvalidStoredParameterError(
            valueSource(row), "parameter_invalid_integer", "Inteiro inválido no valor armazenado do parâmetro.",
          );
        }
        return integer;
      }
      case "BOOL":
        return raw === "true" || raw === "1" ? "true" : "false";
      case "JSON":
        try {
          return JSON.parse(raw);
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
          throw new InvalidParameterJsonError(valueSource(row));
        }
      default:
        return raw;
    }
  }

  // Normalizacao na entrada.
  private normalize(input: string, type: ParameterType, code: string): string {
    switch (type) {
      case "INT": {
        const n = parseParameterInteger(input);
        if (n === null)
          throw new BadRequestException("Informe um inteiro entre -9007199254740991 e 9007199254740991.");
        return String(n);
      }
      case "DECIMAL": {
        if (code === DRY_GOODS_PROVISION && dryGoodsProvisionRate(input) === null) {
          throw new BadRequestException(INVALID_DRY_GOODS_PROVISION);
        }
        return input;
      }
      case "BOOL": {
        const v = String(input).toLowerCase().trim();
        if (!["true", "false", "1", "0"].includes(v)) {
          throw new BadRequestException(
            "Expected boolean ('true'|'false'|'1'|'0')",
          );
        }
        return v === "true" || v === "1" ? "true" : "false";
      }
      case "JSON": {
        let parsed: unknown;
        try {
          parsed = JSON.parse(input);
        } catch {
          throw new BadRequestException("Invalid JSON");
        }
        if (code === CONTRACTOR_PARAMETER && !isContractorList(parsed)) {
          throw new BadRequestException(CONTRACTOR_LIST_ERROR);
        }
        return input;
      }
      default:
        return String(input);
    }
  }
}
