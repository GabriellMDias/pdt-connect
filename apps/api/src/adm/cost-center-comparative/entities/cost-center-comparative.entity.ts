import { ApiProperty } from '@nestjs/swagger';

export interface CostCenterSale {
    costCenterId: number;
    departmentVrId1: number;
    departmentVrDesc: string;
    saleValue: number;
}

export interface CostCenterComparative extends CostCenterSale{
    saleValuePastPeriodData: number,
    percMA: number,
    saleValuePastYearPeriodData: number,
    percAA: number,
    partLastYear: number,
    part: number,
    tendencia: number
}

export class CostCenterComparativeEntity implements CostCenterComparative{
    @ApiProperty({ type: 'integer', description: 'Centro de custo vinculado ao mercadológico de nível 1. Zero representa vínculo ausente.' }) costCenterId: number;
    @ApiProperty({ type: 'integer', description: 'Mercadológico de nível 2 para centros 3, 8, 9 e 11. Nível 1 para os demais.' }) departmentVrId1: number;
    @ApiProperty({ description: 'Descrição do departamento usada também para encontrar correspondência nos períodos anteriores.' }) departmentVrDesc: string;
    @ApiProperty({ description: 'Soma de valortotal nas lojas e no período atual.' }) saleValue: number;
    @ApiProperty({ description: 'Venda da mesma chave no período anterior. Zero quando ausente.' }) saleValuePastPeriodData: number;
    @ApiProperty({ description: 'Variação percentual sobre o período anterior. Zero quando a base é zero.' }) percMA: number;
    @ApiProperty({ description: 'Venda da mesma chave no período do ano anterior. Zero quando ausente.' }) saleValuePastYearPeriodData: number;
    @ApiProperty({ description: 'Variação percentual sobre o ano anterior. Zero quando a base é zero.' }) percAA: number;
    @ApiProperty({ description: 'Participação percentual no total do ano anterior, incluindo departamentos ausentes no período atual.' }) partLastYear: number;
    @ApiProperty({ description: 'Participação percentual no total atual.' }) part: number;
    @ApiProperty({ description: 'Em month, a venda do mês. Em range, venda dividida pelo dia da data final e multiplicada pelos dias daquele mês.' }) tendencia: number;
}
