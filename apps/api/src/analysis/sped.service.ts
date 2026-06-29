import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as readline from 'readline';
import { parseRegistro0000 } from './parsers/registro-0000.parser';
import { parseRegistro0200 } from './parsers/registro-0200.parser';
import { parseRegistroC100 } from './parsers/registro-c100.parser';
import { parseRegistroC170 } from './parsers/registro-c170.parser';
import { Registro0200, Registro0400, RegistroC100, RegistroC170, RegistroC190 } from './parsers/types';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { parseRegistroC190 } from './parsers/registro-c190.parser';
import { getOrCreateAnalysisType } from './utils/getOrCreateAnalysisType';
import { ensureAnalysisFields } from './utils/ensureAnalysisFields';
import {
  AnalysisDataType,
  Prisma,
  SpedRuleKind as PrismaSpedRuleKind,
  SpedRuleSeverity,
  SpedRuleSource as PrismaSpedRuleSource,
} from '@prisma/client';
import { parseRegistro0400 } from './parsers/registro-0400.parser';
import { SpedStorageService } from './sped-storage.service';
import { SpedValidationException } from './exceptions/sped-validation.exception';
import { SpedOfficialItemPredicateService } from './sped-official-item-predicate.service';
import { SpedShadowItemPredicateService } from './sped-shadow-item-predicate.service';
import {
  SpedAnalysisExecutionStatus,
  type SpedAnalysisContext,
  type SpedAnalysisField,
  type SpedAnalysisIssue,
  type SpedAnalysisResultMetadata,
  type SpedAnalysisResultPayload,
  type SpedFileAnalysisResponse,
  type SpedFileAnalysisSummary,
} from './contracts/sped-analysis.contract';
import {
  SpedEffectiveAnalysisCatalogService,
  type EffectiveSpedAnalysisMetadata,
  type EffectiveSpedRule,
} from './sped-effective-analysis-catalog.service';

type ListSpedArquivosArgs = {
  lojas?: number[];
  dataInicial?: string; // YYYY-MM-DD ou ISO 8601 completo
  dataFinal?: string;   // YYYY-MM-DD ou ISO 8601 completo
  page?: number;
  pageSize?: number;
};

@Injectable()
export class SpedService {
  private readonly logger = new Logger(SpedService.name);

  constructor(
    private prisma: PrismaService,
    private readonly spedStorage: SpedStorageService,
    private readonly officialItemPredicate: SpedOfficialItemPredicateService,
    private readonly shadowItemPredicate: SpedShadowItemPredicateService,
    private readonly effectiveCatalog: SpedEffectiveAnalysisCatalogService,
  ) {}
  // Detecta AnalysisDataType com base no valor
  private detectDataType(v: any): 'string' | 'int' | 'decimal' | 'boolean' | 'date' | 'datetime' {
    if (v === null || v === undefined) return 'string';
    if (typeof v === 'boolean') return 'boolean';
    if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'decimal';
    if (v instanceof Date) return (v.getUTCHours() || v.getUTCMinutes() || v.getUTCSeconds()) ? 'datetime' : 'date';
    if (typeof v === 'string') {
      const asNum = Number(v);
      if (!Number.isNaN(asNum)) return Number.isInteger(asNum) ? 'int' : 'decimal';
      const asDate = new Date(v);
      if (!isNaN(asDate.getTime())) return (asDate.getUTCHours() || asDate.getUTCMinutes() || asDate.getUTCSeconds()) ? 'datetime' : 'date';
    }
    return 'string';
  }

  // Constrói definições de campos a partir dos erros (fallback se a análise não declarar fields)
  private buildFieldDefsFromErrors(erros: SpedAnalysisIssue[]): SpedAnalysisField[] {
    const preferred = ['cfop','erro','chave','numDoc','codItem','tipoItem','cstICMS','codPart'];
    const keys = new Set<string>();
    for (const e of erros || []) for (const k of Object.keys(e || {})) keys.add(k);
    const ordered = [
      ...preferred.filter(k => keys.has(k)),
      ...Array.from(keys).filter(k => !preferred.includes(k)).sort()
    ];
    const pickSample = (name: string) => {
      for (const e of erros || []) if (e && name in e) return e[name];
      return null;
    };
    return ordered.map((name, i) => ({
      name,
      description: name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/\s+/g, ' ').trim(),
      order: i,
      dataType: this.detectDataType(pickSample(name)),
    }));
  }

  private firstDayOfMonthUTC(d: Date) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  }

  private getErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }

  private buildResultMetadata(args: {
    code: string;
    metadata: EffectiveSpedAnalysisMetadata;
    source: 'FIXED_CODE' | 'CONFIGURABLE';
    kind: PrismaSpedRuleKind | string;
    rule?: EffectiveSpedRule | null;
    fallbackUsed?: boolean;
  }): SpedAnalysisResultMetadata {
    const version = args.rule?.currentVersion ?? null;

    return {
      code: args.code,
      name: args.metadata.name,
      description: args.metadata.description,
      groupName: args.metadata.groupName,
      severity: args.metadata.severity as SpedRuleSeverity,
      source: args.source as PrismaSpedRuleSource,
      kind: args.kind as PrismaSpedRuleKind,
      executionMode: args.metadata.operationalMode,
      executionOrder: args.metadata.executionOrder,
      ruleId: args.metadata.ruleId,
      ruleVersionId: version?.id ?? null,
      checksum: version?.checksum ?? null,
      fallbackUsed: args.fallbackUsed ?? false,
    };
  }

  private parseReferenceDate(value: string | null) {
    if (!value || !/^\d{8}$/.test(value)) {
      throw new SpedValidationException(
        'Arquivo SPED inválido: data final não encontrada ou inválida no registro 0000.',
      );
    }

    const day = Number(value.slice(0, 2));
    const month = Number(value.slice(2, 4));
    const year = Number(value.slice(4, 8));
    const parsed = new Date(Date.UTC(year, month - 1, day));

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new SpedValidationException(
        'Arquivo SPED inválido: data final não encontrada ou inválida no registro 0000.',
      );
    }

    return parsed;
  }

  /**
   * Processa um arquivo SPED linha por linha,
   * executa as análises disponíveis e salva os resultados no banco.
   */
  async processarArquivo(
    file: Express.Multer.File,
    userId: number,
  ): Promise<SpedFileAnalysisResponse> {
    const metadata = await this.spedStorage.getMetadata(file);
    const arquivo = await this.prisma.arquivoAnalise.create({
      data: {
        arquivoNome: metadata.originalName,
        arquivoNomeArmazenado: metadata.storedName,
        caminhoRelativo: metadata.relativePath,
        tamanhoBytes: metadata.size,
        mimeType: metadata.mimeType,
        hashSha256: metadata.hashSha256,
        mesRef: new Date(),
        userId: userId,
        storeId: 0,
        statusAnaliseId: 2, // Carregando...
      },
    });

    try {
      if (metadata.size === 0) {
        throw new SpedValidationException(
          'Arquivo SPED inválido: o arquivo está vazio.',
        );
      }

      // Cria um stream para leitura do arquivo linha a linha
      const fileStream = fs.createReadStream(file.path);
      const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity,
      });

      // Mapa que agrupa C100 e seus respectivos C170
      const notas = new Map<string, { c100: RegistroC100; itens: RegistroC170[]; resumosC190: RegistroC190[] }>();
      let chaveAtual: string | null = null;
      let cnpjLoja: string | null = null;
      let dtFin: string | null = null;
      let registro0000Encontrado = false;
      let lineNumber = 0;

      const itens0200 = new Map<string, Registro0200>();
      const R0400 = new Map<string, Registro0400>()

      const modelosValidos = ['01', '1B', '04', '55', '65']; // Modelos permitidos para análise

      // Leitura do arquivo linha por linha
      for await (const line of rl) {
        lineNumber += 1;
        const tipo = line.split('|')[1];

        try {
          // Captura o CNPJ da loja (registro 0000)
          if (tipo === '0000') {
            registro0000Encontrado = true;
            const { CNPJ, DT_FIN } = parseRegistro0000(line);
            cnpjLoja = CNPJ?.trim() || null;
            dtFin = DT_FIN?.trim() || null;
          }

          // Registro 0200: itens
          if (tipo === '0200') {
            const r0200 = parseRegistro0200(line);
            itens0200.set(r0200.COD_ITEM, r0200);
          }

          // Registro 0400:  TABELA DE NATUREZA DA OPERAÇÃO/PRESTAÇÃO
          if(tipo === '0400') {
            const r0400 = parseRegistro0400(line);
            R0400.set(r0400.COD_NAT, r0400)
          }

          // Registro C100: inicia uma nova nota
          if (tipo === 'C100') {
            const c100 = parseRegistroC100(line);

            // Ignora modelos que não estão na lista
            if (!modelosValidos.includes(c100.COD_MOD)) {
              chaveAtual = null;
              continue;
            }

            chaveAtual = c100.CHV_NFE;
            notas.set(chaveAtual, { c100, itens: [], resumosC190: [] });
          }

          // Registro C170: adiciona item à nota corrente
          if (tipo === 'C170' && chaveAtual) {
            const c170 = parseRegistroC170(line, chaveAtual);
            notas.get(chaveAtual)?.itens.push(c170);
          }

          // Registro C190: adiciona o resumo à nota corrente
          if (tipo === 'C190' && chaveAtual) {
            const c190 = parseRegistroC190(line, chaveAtual)
            notas.get(chaveAtual)?.resumosC190.push(c190)
          }
        } catch (error) {
          if (error instanceof SpedValidationException) throw error;

          throw new SpedValidationException(
            `Arquivo SPED inválido: não foi possível processar o registro ${tipo || 'desconhecido'} na linha ${lineNumber}.`,
          );
        }
      }

      if (!registro0000Encontrado) {
        throw new SpedValidationException(
          'Arquivo SPED inválido: registro 0000 não encontrado.',
        );
      }

      if (!cnpjLoja) {
        throw new SpedValidationException(
          'Arquivo SPED inválido: CNPJ não encontrado no registro 0000.',
        );
      }

      const referenceDate = this.parseReferenceDate(dtFin);

      // Busca a loja correspondente no banco
      const store = await this.prisma.store.findUnique({
        where: { cnpj: cnpjLoja },
      });

      if (!store) {
        throw new SpedValidationException(
          `Arquivo SPED inválido: loja com CNPJ ${cnpjLoja} não encontrada.`,
        );
      }

      const resultados: SpedFileAnalysisSummary[] = [];
      const fixedResultsByCode = new Map<
        string,
        { issues: SpedAnalysisIssue[] }
      >();
      const analysisContext: SpedAnalysisContext = {
        notas,
        itens0200,
        registros0400: R0400,
      };
      let catalog = this.effectiveCatalog.buildFixedFallbackCatalog();
      let officialItemPredicateRulesByCode = new Map<string, EffectiveSpedRule>();
      const handledOfficialRuleCodes = new Set<string>();

      try {
        catalog = await this.effectiveCatalog.load();
        officialItemPredicateRulesByCode =
          await this.officialItemPredicate.findOfficialRulesByCode(
            Array.from(catalog.officialRulesByCode.values()),
          );
      } catch (error) {
        this.logger.error(
          `SPED effective catalog load status=${SpedAnalysisExecutionStatus.FAILED} fallback=fixed_catalog error=${this.getErrorMessage(error)}`,
          error instanceof Error ? error.stack : undefined,
        );
      }

      // Executa as analises fixas efetivas com os metadados administrativos.
      for (const effectiveAnalysis of catalog.fixedAnalyses) {
        const analise = effectiveAnalysis.definition;
        const effectiveMetadata = effectiveAnalysis.metadata;
        // Garante que o tipo de análise existe no banco
        const tipo = await getOrCreateAnalysisType(this.prisma, {
          code: analise.code,
          description: effectiveMetadata.name,
          groupName: effectiveMetadata.groupName,
        });
        await ensureAnalysisFields(this.prisma, tipo.id, analise.fields.map((field) => {return {key: field.name, label: field.description, dataType: field.dataType as AnalysisDataType, order: field.order}}))
        
        // Executa a análise passando todas as notas lidas
        const executionStartedAt = Date.now();
        let erros: SpedAnalysisIssue[];
        let resultFields: SpedAnalysisField[] | null = null;
        let resultSource: 'FIXED_CODE' | 'CONFIGURABLE' = 'FIXED_CODE';
        let fallbackUsed = false;
        let officialExecution:
          | Awaited<
              ReturnType<
                typeof this.officialItemPredicate.executeOrFallback
              >
            >['execution']
          | undefined;
        const officialRule = officialItemPredicateRulesByCode.get(analise.code);

        if (officialRule) {
          handledOfficialRuleCodes.add(analise.code);
          const outcome = await this.officialItemPredicate.executeOrFallback({
            rule: officialRule,
            fixedAnalysis: analise,
            context: analysisContext,
            arquivoAnaliseId: arquivo.id,
          });

          erros = outcome.issues;
          resultFields = outcome.fields;
          officialExecution = outcome.execution;
          resultSource = outcome.source;
          fallbackUsed = outcome.fallbackUsed;

          if (outcome.source === 'FIXED_CODE') {
            fixedResultsByCode.set(analise.code, { issues: erros });
          }
        } else {
          try {
            erros = analise.execute(notas, itens0200, R0400);
            const durationMs = Date.now() - executionStartedAt;
            this.logger.log(
              `SPED analysis code=${analise.code} source=${analise.source} kind=${analise.kind} severity=${analise.severity} status=${SpedAnalysisExecutionStatus.SUCCESS} durationMs=${durationMs} issues=${erros.length}`,
            );
            fixedResultsByCode.set(analise.code, { issues: erros });
          } catch (error) {
            const durationMs = Date.now() - executionStartedAt;
            this.logger.error(
              `SPED analysis code=${analise.code} source=${analise.source} kind=${analise.kind} severity=${analise.severity} status=${SpedAnalysisExecutionStatus.FAILED} durationMs=${durationMs} error=${this.getErrorMessage(error)}`,
              error instanceof Error ? error.stack : undefined,
            );
            throw error;
          }
        }

        // Salva o resultado da análise no banco
        // Cache unificado: grava em AnalysisResult (granularity: 'month')
        try {
          const arq = await this.prisma.arquivoAnalise.findUnique({ where: { id: arquivo.id }, select: { storeId: true, mesRef: true } });
          const storeId = arq?.storeId ?? null;
          const bucket = arq?.mesRef ? this.firstDayOfMonthUTC(new Date(arq.mesRef)) : new Date();

          const fieldDefs = resultFields?.length
            ? resultFields
            : analise.fields.length
            ? analise.fields
            : this.buildFieldDefsFromErrors(erros);
          const resultPayload: SpedAnalysisResultPayload = {
            fields: fieldDefs,
            errors: erros,
            summary: {
              totalNotas: notas.size,
              notasComErro:
                effectiveMetadata.groupName === 'Relatórios SPED'
                  ? 0
                  : erros.length,
            },
            metadata: this.buildResultMetadata({
              code: analise.code,
              metadata: effectiveMetadata,
              source: resultSource,
              kind:
                resultSource === 'CONFIGURABLE' && officialRule
                  ? officialRule.kind
                  : analise.kind,
              rule: officialRule ?? null,
              fallbackUsed,
            }),
          };
          
          const analysisResult = await this.prisma.analysisResult.create({
            data: {
              analysisTypeId: tipo.id,
              storeId,              // se aplicável
              bucket, // 1º dia do mês 00:00Z
              granularity: 'month',
              data: resultPayload as unknown as Prisma.InputJsonValue,
              sourceStart: arq?.mesRef ? this.firstDayOfMonthUTC(new Date(arq.mesRef)) : null,
              sourceEnd: arq?.mesRef ? new Date(Date.UTC(new Date(arq.mesRef).getUTCFullYear(), new Date(arq.mesRef).getUTCMonth()+1, 0, 23,59,59)) : null,
              arquivoAnaliseId: arquivo.id,
            },
          });

          if (officialExecution) {
            await this.officialItemPredicate.persistOfficialSuccess({
              arquivoAnaliseId: arquivo.id,
              analysisResultId: analysisResult?.id ?? null,
              execution: officialExecution,
            });
            this.logger.debug(
              `SPED official result persisted code=${analise.code} arquivoAnaliseId=${arquivo.id} analysisResultId=${analysisResult?.id?.toString() ?? 'null'} issues=${erros.length} source=${resultSource} fallback=${fallbackUsed}`,
            );
          }
        } catch (error) {
          this.logger.error(
            `SPED analysis result persistence code=${analise.code} status=${SpedAnalysisExecutionStatus.FAILED} error=${this.getErrorMessage(error)}`,
            error instanceof Error ? error.stack : undefined,
          );
          // Mantém o comportamento atual: falha de persistência isolada não interrompe o arquivo.
        }
      
        // Adiciona ao resumo de resultados
        resultados.push({
          tipo: analise.code,
          descricao: effectiveMetadata.name,
          totalNotas: notas.size,
          notasComErro: erros.length,
        });
      }

      for (const officialRule of catalog.standaloneOfficialRules) {
        if (
          handledOfficialRuleCodes.has(officialRule.code) ||
          !officialItemPredicateRulesByCode.has(officialRule.code)
        ) {
          continue;
        }

        const outcome = await this.officialItemPredicate.executeStandalone({
          rule: officialRule,
          context: analysisContext,
          arquivoAnaliseId: arquivo.id,
        });

        if (!outcome?.execution) continue;

        const tipo = await getOrCreateAnalysisType(this.prisma, {
          code: officialRule.code,
          description: officialRule.name,
          groupName: officialRule.group?.name ?? 'Regras SPED configuráveis',
        });
        await ensureAnalysisFields(
          this.prisma,
          tipo.id,
          outcome.fields.map((field) => ({
            key: field.name,
            label: field.description,
            dataType: field.dataType as AnalysisDataType,
            order: field.order,
          })),
        );

        try {
          const arq = await this.prisma.arquivoAnalise.findUnique({
            where: { id: arquivo.id },
            select: { storeId: true, mesRef: true },
          });
          const storeId = arq?.storeId ?? null;
          const bucket = arq?.mesRef
            ? this.firstDayOfMonthUTC(new Date(arq.mesRef))
            : new Date();
          const resultPayload: SpedAnalysisResultPayload = {
            fields: outcome.fields.length
              ? outcome.fields
              : this.buildFieldDefsFromErrors(outcome.issues),
            errors: outcome.issues,
            summary: {
              totalNotas: notas.size,
              notasComErro: outcome.issues.length,
            },
            metadata: this.buildResultMetadata({
              code: officialRule.code,
              metadata: {
                ruleId: officialRule.id,
                name: officialRule.name,
                description: officialRule.description,
                groupName:
                  officialRule.group?.name ?? 'Regras SPED configuráveis',
                severity: officialRule.severity,
                executionOrder: officialRule.executionOrder,
                operationalMode: officialRule.operationalMode,
              },
              source: 'CONFIGURABLE',
              kind: officialRule.kind,
              rule: officialRule,
            }),
          };
          const analysisResult = await this.prisma.analysisResult.create({
            data: {
              analysisTypeId: tipo.id,
              storeId,
              bucket,
              granularity: 'month',
              data: resultPayload as unknown as Prisma.InputJsonValue,
              sourceStart: arq?.mesRef
                ? this.firstDayOfMonthUTC(new Date(arq.mesRef))
                : null,
              sourceEnd: arq?.mesRef
                ? new Date(
                    Date.UTC(
                      new Date(arq.mesRef).getUTCFullYear(),
                      new Date(arq.mesRef).getUTCMonth() + 1,
                      0,
                      23,
                      59,
                      59,
                    ),
                  )
                : null,
              arquivoAnaliseId: arquivo.id,
            },
          });

          await this.officialItemPredicate.persistOfficialSuccess({
            arquivoAnaliseId: arquivo.id,
            analysisResultId: analysisResult?.id ?? null,
            execution: outcome.execution,
          });
          this.logger.debug(
            `SPED standalone official result persisted code=${officialRule.code} arquivoAnaliseId=${arquivo.id} analysisResultId=${analysisResult?.id?.toString() ?? 'null'} issues=${outcome.issues.length}`,
          );
        } catch (error) {
          this.logger.error(
            `SPED standalone configurable persistence code=${officialRule.code} status=${SpedAnalysisExecutionStatus.FAILED} error=${this.getErrorMessage(error)}`,
            error instanceof Error ? error.stack : undefined,
          );
        }

        resultados.push({
          tipo: officialRule.code,
          descricao: officialRule.name,
          totalNotas: notas.size,
          notasComErro: outcome.issues.length,
        });
      }

      await this.shadowItemPredicate.run({
        arquivoAnaliseId: arquivo.id,
        context: analysisContext,
        fixedResultsByCode,
        rules: catalog.shadowRules,
      });

       await this.prisma.arquivoAnalise.update({
        where: { 
          id: arquivo.id },
        data: { 
          mesRef: referenceDate,
          storeId: store.id,
          statusAnaliseId: 1 
        }, // Processo Finalizado
      });

      // Retorna um resumo com os dados da loja e resultados das análises
      return {
        loja: store.storeName,
        totalAnalises: resultados.length,
        resultados,
      };
    } catch (error) {
      try {
        await this.prisma.arquivoAnalise.update({
          where: { id: arquivo.id },
          data: { statusAnaliseId: 0 }, // Erro
        });
      } catch (statusError) {
        this.logger.error(
          `SPED arquivo status update status=${SpedAnalysisExecutionStatus.FAILED} arquivoAnaliseId=${arquivo.id} error=${this.getErrorMessage(statusError)}`,
          statusError instanceof Error ? statusError.stack : undefined,
        );
        // Preserva o erro original do processamento.
      }
      throw error;
    }
  }

  async getArquivoAnalise(args: ListSpedArquivosArgs) {
    const { lojas, dataInicial, dataFinal } = args;
    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, args.pageSize ?? 20));

    // monta filtro
    const where = {
      ...(lojas && lojas.length ? { storeId: { in: lojas } } : {}),
      ...(dataInicial || dataFinal
        ? {
            mesRef: {
              gte: dataInicial
                ? parseArquivoAnaliseDate(dataInicial, 'start')
                : undefined,
              lte: dataFinal
                ? parseArquivoAnaliseDate(dataFinal, 'end')
                : undefined,
            },
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.arquivoAnalise.count({ where }),
      this.prisma.arquivoAnalise.findMany({
        where,
        orderBy: { dataImportacao: 'desc' },
        include: {
          user: { select: { name: true } },
          store: { select: { storeName: true } },
          statusAnalise: { select: { descricao: true } },
        },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getSpedAnalise(arquivoAnaliseId: number) {
    const results = await this.prisma.analysisResult.findMany({
      where: { arquivoAnaliseId, granularity: 'month' },
      include: { analysisType: { select: { code: true, description: true, groupName: true } } }
    });

    return results
      .map((result) => {
        const metadata = readResultMetadata(result.data);
        if (!metadata) return result;

        return {
          ...result,
          analysisType: {
            code: metadata.code,
            description: metadata.name,
            groupName: metadata.groupName,
          },
        };
      })
      .sort((current, next) => {
        const currentOrder =
          readResultMetadata(current.data)?.executionOrder ??
          Number.MAX_SAFE_INTEGER;
        const nextOrder =
          readResultMetadata(next.data)?.executionOrder ??
          Number.MAX_SAFE_INTEGER;
        return currentOrder - nextOrder;
      });
  }
}

function readResultMetadata(
  data: Prisma.JsonValue,
): SpedAnalysisResultMetadata | null {
  if (!data || Array.isArray(data) || typeof data !== 'object') return null;
  const metadata = (data as Prisma.JsonObject).metadata;
  if (!metadata || Array.isArray(metadata) || typeof metadata !== 'object') {
    return null;
  }

  const value = metadata as Prisma.JsonObject;
  if (
    typeof value.code !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.groupName !== 'string'
  ) {
    return null;
  }

  return value as unknown as SpedAnalysisResultMetadata;
}

function parseArquivoAnaliseDate(value: string, boundary: 'start' | 'end') {
  const normalized = value.trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalized);
  const parsed = new Date(
    dateOnly
      ? `${normalized}T${boundary === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`
      : normalized,
  );

  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(
      'Informe data inicial e data final em formato ISO 8601 valido.',
    );
  }

  return parsed;
}
