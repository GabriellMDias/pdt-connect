// src/parameters/parameters.service.ts
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ParameterScope, ParameterType } from "@prisma/client";
import { PrismaService } from "../../db/prisma/prisma.service";
import { UpdateParameterDto } from "./dto/update-parameter.dto";

const SECRET_MASK = "********";
const SECRET_PARAMETER_CODES = new Set(["SMTP_PASSWORD", "WEATHER_API_KEY"]);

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
      value: this.formatValueForResponse(def.code, val.value, def.type) as T,
      source: val.tenantKey.startsWith("STORE:") ? "STORE" : "GLOBAL",
    };
  }

  // Uso interno do backend quando um servico precisa do valor real.
  async getRawEffectiveByCode<T = any>(code: string, storeId?: number) {
    const { def, val } = await this.resolveEffectiveValue(code, storeId);

    return {
      code: def.code,
      type: def.type,
      scope: def.scope,
      value: this.parseValue(val.value, def.type) as T,
      source: val.tenantKey.startsWith("STORE:") ? "STORE" : "GLOBAL",
    };
  }

  // Lista definitions + (opcional) effective value p/ uma loja.
  async listAll(storeId?: number) {
    const defs = await this.prisma.parameterDefinition.findMany({
      include: { values: true, group: true },
      orderBy: [{ groupId: "asc" }, { code: "asc" }],
    });

    return defs.map((def) => {
      const storeVal = storeId
        ? def.values.find((v) => v.tenantKey === `STORE:${storeId}`)
        : undefined;
      const globalVal = def.values.find((v) => v.tenantKey === "GLOBAL");
      const chosen = storeVal ?? globalVal;

      return {
        code: def.code,
        description: def.description,
        group: def.group?.code ?? null,
        groupName: def.group?.name ?? null,
        scope: def.scope,
        type: def.type,
        value: chosen
          ? this.formatValueForResponse(def.code, chosen.value, def.type)
          : null,
        source: chosen
          ? chosen.tenantKey.startsWith("STORE:")
            ? "STORE"
            : "GLOBAL"
          : null,
      };
    });
  }

  // Edita valor (GLOBAL ou por loja). Sem criar Definition, sem deletar nada.
  async patchValue(code: string, dto: UpdateParameterDto) {
    const def = await this.prisma.parameterDefinition.findUnique({
      where: { code },
    });
    if (!def) throw new NotFoundException(`Parameter '${code}' not found`);

    const wantsStore = dto.storeId !== undefined && dto.storeId !== null;
    const tenantKey = wantsStore ? `STORE:${dto.storeId}` : "GLOBAL";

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
      const existing = await this.prisma.parameterValue.findUnique({
        where: { definitionId_tenantKey: { definitionId: def.id, tenantKey } },
      });
      if (!existing) {
        throw new BadRequestException("Informe um valor para este parametro.");
      }

      return {
        code: def.code,
        scope: def.scope,
        type: def.type,
        value: this.formatValueForResponse(def.code, existing.value, def.type),
        source: wantsStore ? "STORE" : "GLOBAL",
      };
    }

    const normalized = this.normalize(dto.value, def.type);

    const dataBase: any = {
      definitionId: def.id,
      tenantKey,
      value: normalized,
    };
    if (wantsStore) dataBase.storeId = dto.storeId;

    const updated = await this.prisma.parameterValue.upsert({
      where: { definitionId_tenantKey: { definitionId: def.id, tenantKey } },
      update: { value: normalized },
      create: dataBase,
    });

    return {
      code: def.code,
      scope: def.scope,
      type: def.type,
      value: this.formatValueForResponse(def.code, updated.value, def.type),
      source: wantsStore ? "STORE" : "GLOBAL",
    };
  }

  private async resolveEffectiveValue(code: string, storeId?: number) {
    const def = await this.prisma.parameterDefinition.findUnique({
      where: { code },
      include: { values: true },
    });
    if (!def) throw new NotFoundException(`Parameter '${code}' not found`);

    let val = storeId
      ? def.values.find((v) => v.tenantKey === `STORE:${storeId}`)
      : undefined;

    if (!val) {
      val = def.values.find((v) => v.tenantKey === "GLOBAL");
    }
    if (!val) throw new NotFoundException(`No value set for '${code}'`);

    return { def, val };
  }

  private formatValueForResponse(
    code: string,
    raw: string,
    type: ParameterType,
  ): any {
    if (this.isSecretParameter(code)) {
      return raw ? SECRET_MASK : "";
    }
    return this.parseValue(raw, type);
  }

  private isSecretParameter(code: string): boolean {
    return SECRET_PARAMETER_CODES.has(code);
  }

  // Conversao de saida.
  private parseValue(raw: string, type: ParameterType): any {
    switch (type) {
      case "INT":
        return Number(raw);
      case "BOOL":
        return raw === "true" || raw === "1" ? "true" : "false";
      case "JSON":
        return JSON.parse(raw);
      default:
        return raw;
    }
  }

  // Normalizacao na entrada.
  private normalize(input: string, type: ParameterType): string {
    switch (type) {
      case "INT": {
        const n = Number(input);
        if (!Number.isInteger(n))
          throw new BadRequestException("Expected integer");
        return String(n);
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
        try {
          JSON.parse(input);
        } catch {
          throw new BadRequestException("Invalid JSON");
        }
        return input;
      }
      default:
        return String(input);
    }
  }
}
