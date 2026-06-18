import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as readline from 'readline';
import { SpedAnalysisContext } from './contracts/sped-analysis.contract';
import { SpedValidationException } from './exceptions/sped-validation.exception';
import { parseRegistro0000 } from './parsers/registro-0000.parser';
import { parseRegistro0200 } from './parsers/registro-0200.parser';
import { parseRegistro0400 } from './parsers/registro-0400.parser';
import { parseRegistroC100 } from './parsers/registro-c100.parser';
import { parseRegistroC170 } from './parsers/registro-c170.parser';
import { parseRegistroC190 } from './parsers/registro-c190.parser';
import {
  Registro0200,
  Registro0400,
  RegistroC100,
  RegistroC170,
  RegistroC190,
} from './parsers/types';

@Injectable()
export class SpedFileContextService {
  async parseFile(filePath: string): Promise<SpedAnalysisContext> {
    const fileStream = fs.createReadStream(filePath);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity,
    });

    const notas = new Map<
      string,
      { c100: RegistroC100; itens: RegistroC170[]; resumosC190: RegistroC190[] }
    >();
    const itens0200 = new Map<string, Registro0200>();
    const registros0400 = new Map<string, Registro0400>();
    const modelosValidos = ['01', '1B', '04', '55', '65'];

    let chaveAtual: string | null = null;
    let registro0000Encontrado = false;
    let cnpjLoja: string | null = null;
    let lineNumber = 0;

    for await (const line of rl) {
      lineNumber += 1;
      const tipo = line.split('|')[1];

      try {
        if (tipo === '0000') {
          registro0000Encontrado = true;
          const { CNPJ } = parseRegistro0000(line);
          cnpjLoja = CNPJ?.trim() || null;
        }

        if (tipo === '0200') {
          const registro = parseRegistro0200(line);
          itens0200.set(registro.COD_ITEM, registro);
        }

        if (tipo === '0400') {
          const registro = parseRegistro0400(line);
          registros0400.set(registro.COD_NAT, registro);
        }

        if (tipo === 'C100') {
          const c100 = parseRegistroC100(line);
          if (!modelosValidos.includes(c100.COD_MOD)) {
            chaveAtual = null;
            continue;
          }

          chaveAtual = c100.CHV_NFE;
          notas.set(chaveAtual, { c100, itens: [], resumosC190: [] });
        }

        if (tipo === 'C170' && chaveAtual) {
          const c170 = parseRegistroC170(line, chaveAtual);
          notas.get(chaveAtual)?.itens.push(c170);
        }

        if (tipo === 'C190' && chaveAtual) {
          const c190 = parseRegistroC190(line, chaveAtual);
          notas.get(chaveAtual)?.resumosC190.push(c190);
        }
      } catch (error) {
        if (error instanceof SpedValidationException) throw error;

        throw new SpedValidationException(
          `Arquivo SPED invalido: nao foi possivel processar o registro ${tipo || 'desconhecido'} na linha ${lineNumber}.`,
        );
      }
    }

    if (!registro0000Encontrado) {
      throw new SpedValidationException(
        'Arquivo SPED invalido: registro 0000 nao encontrado.',
      );
    }

    if (!cnpjLoja) {
      throw new SpedValidationException(
        'Arquivo SPED invalido: CNPJ nao encontrado no registro 0000.',
      );
    }

    return {
      notas,
      itens0200,
      registros0400,
    };
  }
}
