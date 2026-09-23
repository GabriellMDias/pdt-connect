import { MonthlyResult } from "@prisma/client";
export declare class MonthlyResultEntity implements MonthlyResult {
    id: number;
    storeId: number;
    costCenterId: number;
    date: Date;
    recBruta: number;
    devolucao: number;
    imposto: number;
    custo: number;
    embalagem: number;
    quebra: number;
    recCom: number;
    despesaPessoal: number;
    despesaPessoalRat: number;
    despesaOperacional: number;
}
