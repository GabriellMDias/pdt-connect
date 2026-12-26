# DTOs e validações declaradas

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

Herança e mapped types aparecem como declarados; campos herdados e validadores personalizados devem ser consultados na fonte.

## ListConsumptionProductsQueryDto

[Fonte](../../../apps/api/src/adm/consumo/dto/list-consumption-products.query.dto.ts)

```ts
class ListConsumptionProductsQueryDto  {
@ApiPropertyOptional({
    example: 'arroz',
    description: 'Busca por codigo ou descricao do produto.',
  })
@IsOptional()
@IsString()
search?: string;
@ApiPropertyOptional({ example: 50, default: 50 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
limit: number;
}
```

## ListConsumptionTypesQueryDto

[Fonte](../../../apps/api/src/adm/consumo/dto/list-consumption-types.query.dto.ts)

```ts
class ListConsumptionTypesQueryDto  {
@ApiPropertyOptional({
    example: 'perda',
    description: 'Busca por codigo ou descricao do tipo de consumo.',
  })
@IsOptional()
@IsString()
search?: string;
@ApiPropertyOptional({ example: 50, default: 50 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(200)
limit: number;
}
```

## ListConsumptionsQueryDto

[Fonte](../../../apps/api/src/adm/consumo/dto/list-consumptions.query.dto.ts)

```ts
class ListConsumptionsQueryDto  {
@ApiProperty({
    example: '2026-01-01',
    description: 'Data inicial (YYYY-MM-DD).',
  })
@IsDateString()
initialDate: string;
@ApiProperty({
    example: '2026-01-31',
    description: 'Data final (YYYY-MM-DD).',
  })
@IsDateString()
finalDate: string;
@ApiPropertyOptional({
    type: Number,
    isArray: true,
    example: [1, 5],
    description: 'Lojas filtradas. Aceita repeticao ou string separada por virgula.',
  })
@IsOptional()
@IsArray()
@Transform(({ value }) => parseNumberArray(value))
@IsInt({ each: true })
@Min(1, { each: true })
storeIds?: number[];
@ApiPropertyOptional({ example: 27 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
consumptionTypeId?: number;
@ApiPropertyOptional({ example: 12345 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
productId?: number;
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ example: 50, default: 50 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(200)
pageSize: number;
}
```

## ReverseConsumptionsDto

[Fonte](../../../apps/api/src/adm/consumo/dto/reverse-consumptions.dto.ts)

```ts
class ReverseConsumptionsDto  {
@ApiProperty({
    type: [Number],
    example: [123, 124],
    description: 'IDs dos lancamentos de consumo selecionados.',
  })
@IsArray()
@ArrayNotEmpty()
@Type(() => Number)
@IsInt({ each: true })
@Min(1, { each: true })
consumptionIds: number[];
}
```

## ControleQuebrasQueryDto

[Fonte](../../../apps/api/src/adm/controle-quebras/dto/controle-quebras.query.dto.ts)

```ts
class ControleQuebrasQueryDto  {
@ApiProperty({
    example: "2026-01-01",
    description: "Data inicial (YYYY-MM-DD)",
  })
@IsDateString()
initialDate: string;
@ApiProperty({
    example: "2026-01-31",
    description: "Data final (YYYY-MM-DD)",
  })
@IsDateString()
finalDate: string;
@ApiPropertyOptional({
    type: [Number],
    example: [1, 5],
    description: "IDs de loja",
  })
@IsOptional()
@IsArray()
@Transform(({ value, obj }) => parseNumberArray(value ?? obj.storeId))
@IsInt({ each: true })
@Min(1, { each: true })
storeIds?: number[];
@ApiPropertyOptional({
    type: [String],
    example: ["1:1", "2:5"],
    description: "Pares mercadologico1:mercadologico2",
  })
@IsOptional()
@IsArray()
@Transform(({ value }) => parseStringArray(value))
@Matches(/^\d+:\d+$/, { each: true })
mercadologicoPair?: string[];
}
```

## CostCenterComparativeQueryDto

[Fonte](../../../apps/api/src/adm/cost-center-comparative/dto/cost-center-comparative.query.dto.ts)

```ts
class CostCenterComparativeQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
      if (Array.isArray(value)) return value.map((v) => Number(v));
      // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
      return String(value).split(',').map((v) => Number(v.trim()));
    })
storeId: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
@ApiProperty({enum: CompareMode, enumName: 'CompareMode'})
@Transform(({ value }) => String(value).toLowerCase())
@IsEnum(CompareMode)
mode: CompareMode;
}
```

## CostCenterTypeItemDto

[Fonte](../../../apps/api/src/adm/cost-centers/dto/create-cost-center-type.dto.ts)

```ts
class CostCenterTypeItemDto  {
@ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647, description: 'Centro com hierarquia completa no nível 3 do VRMaster.' })
@IsInt()
@Max(2147483647)
@IsPositive()
@Transform(({ value }) => typeof value === 'string' ? Number(value) : value)
costCenterId?: number | null;
@ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
@IsInt()
@Max(2147483647)
@IsPositive()
@Transform(({ value }) => typeof value === 'string' ? Number(value) : value)
storeId?: number | null;
@ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
@IsOptional()
@IsNumber()
@Min(0)
@Type(() => Number)
percentage?: number | null;
@ApiPropertyOptional({ type: Boolean, nullable: true })
@IsOptional()
@IsBoolean()
@Type(() => Boolean)
participation?: boolean | null;
}
```

## CreateCostCenterTypeDto

[Fonte](../../../apps/api/src/adm/cost-centers/dto/create-cost-center-type.dto.ts)

```ts
class CreateCostCenterTypeDto  {
@ApiProperty()
@IsString()
@Type(() => String)
description: string;
@ApiPropertyOptional({ type: Number, nullable: true })
@IsOptional()
@IsNumber()
@IsPositive()
@Type(() => Number)
id_costcentertype_vr?: number;
@ApiPropertyOptional({ type: Number, nullable: true })
@IsOptional()
@IsNumber()
@IsPositive()
@Type(() => Number)
codcencus_sankhya?: number | null;
@ApiProperty()
@IsBoolean()
@Type(() => Boolean)
useParticipationStore: boolean;
@ApiProperty()
@IsBoolean()
@Type(() => Boolean)
useParticipationCostCenter: boolean;
@ApiProperty()
@IsBoolean()
@Type(() => Boolean)
verified?: boolean | null;
@ApiPropertyOptional({ type: Boolean, nullable: true })
@IsOptional()
@IsBoolean()
@Type(() => Boolean)
activeStatus?: boolean | null;
@ApiProperty({
        type: [CostCenterTypeItemDto], minItems: 1,
        description: 'Itens totalmente por percentual, com soma arredondada em 100, ou totalmente por participação.',
    })
@IsArray()
@ValidateNested({ each: true })
@Type(() => CostCenterTypeItemDto)
costCenterTypeItems: CostCenterTypeItemDto[];
}
```

## CreateCostCenterDto

[Fonte](../../../apps/api/src/adm/cost-centers/dto/create-cost-center.dto.ts)

```ts
class CreateCostCenterDto  {
@IsNumber()
@ApiProperty()
id: number;
@IsString()
@ApiProperty()
description: string;
@IsBoolean()
@ApiProperty()
activeStatus: boolean;
}
```

## UpdateCostCenterTypeDto

[Fonte](../../../apps/api/src/adm/cost-centers/dto/update-cost-center-type.dto.ts)

```ts
class UpdateCostCenterTypeDto extends PartialType(OmitType(CreateCostCenterTypeDto, ['id_costcentertype_vr'])) {
@ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 2147483647,
        description: 'Novo vínculo local. Para trocar o ID, omita descrição, situação e a substituição dos itens.' })
@ValidateIf((_, value) => value !== undefined)
@Transform(({ value }) => typeof value === 'string' ? Number(value) : value)
@IsInt()
@Min(1)
@Max(2147483647)
id_costcentertype_vr?: number;
@ApiPropertyOptional({ type: 'integer',
        description: 'ID VR lido ao abrir a edição. Uma divergência gera 409 sem alterar o cadastro.' })
@ValidateIf((_, value) => value !== undefined)
@IsInt()
expectedVrTypeId?: number;
@ApiPropertyOptional({ type: [CostCenterTypeItemDto], nullable: true, minItems: 1,
        description: 'Substitui os itens quando informado; null preserva os itens existentes.' })
costCenterTypeItems?: CostCenterTypeItemDto[];
}
```

## UpdateCostCenterDto

[Fonte](../../../apps/api/src/adm/cost-centers/dto/update-cost-center.dto.ts)

```ts
class UpdateCostCenterDto extends PartialType(CreateCostCenterDto) {
@ApiPropertyOptional({ type: Boolean, nullable: true })
activeStatus?: boolean;
}
```

## CurvaAbcQueryDto

[Fonte](../../../apps/api/src/adm/curva-abc/dto/curva-abc.query.dto.ts)

```ts
class CurvaAbcQueryDto  {
@ApiProperty({
    type: [Number],
    example: [1, 5],
    description: "IDs de loja",
  })
@IsArray()
@ArrayNotEmpty()
@Transform(({ value }) => parseNumberArray(value) ?? [])
@IsInt({ each: true })
@Min(1, { each: true })
storeId: number[];
@ApiProperty({
    example: "2026-01-01",
    description: "Data inicial (YYYY-MM-DD)",
  })
@IsDateString()
initialDate: string;
@ApiProperty({
    example: "2026-01-31",
    description: "Data final (YYYY-MM-DD)",
  })
@IsDateString()
finalDate: string;
@ApiPropertyOptional({
    type: [String],
    example: ["1:1", "2:5"],
    description: "Pares mercadologico1:mercadologico2",
  })
@IsOptional()
@IsArray()
@Transform(({ value }) => parseStringArray(value))
@Matches(/^\d+:\d+$/, { each: true })
mercadologicoPair?: string[];
}
```

## CreateDepartmentDto

[Fonte](../../../apps/api/src/adm/departments/dto/create-department.dto.ts)

```ts
class CreateDepartmentDto  {
@IsNumber()
@ApiProperty({ description: 'ID de um centro de custo existente no PDT. Sem conversão declarada de strings.' })
costCenterId: number;
@IsString()
@ApiProperty({ description: 'Descrição preservada como enviada, incluindo espaços ou texto vazio.' })
description: string;
@IsNumber()
@ApiProperty({ description: 'Primeiro componente da hierarquia mercadológica.' })
departmentVrId1: number;
@IsNumber()
@ApiProperty({ description: 'Segundo componente da hierarquia mercadológica.' })
departmentVrId2: number;
@IsNumber()
@IsPositive()
@ApiProperty({ minimum: 0, exclusiveMinimum: true, description: 'Número positivo. O cadastro manual admite níveis além dos importados do VRMaster.' })
level: number;
}
```

## UpdateDepartmentDto

[Fonte](../../../apps/api/src/adm/departments/dto/update-department.dto.ts)

```ts
class UpdateDepartmentDto extends PartialType(CreateDepartmentDto) {

}
```

## CreateDailyResultLineConfigDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-config/dto/create-daily-result-line-config.dto.ts)

```ts
class CreateDailyResultLineConfigDto  {
@ApiProperty({ example: 'recBruta', minLength: 1 })
@IsString()
@IsNotEmpty()
lineId: string;
@ApiProperty({ example: 'RECEITA BRUTA DE VENDAS', minLength: 1 })
@IsString()
@IsNotEmpty()
label: string;
@ApiProperty({ type: 'integer', example: 1 })
@IsInt()
order: number;
@ApiProperty({ enum: DailyResultLineSourceType })
@IsEnum(DailyResultLineSourceType)
sourceType: DailyResultLineSourceType;
@ApiPropertyOptional(dailyResultFormat)
@IsOptional()
@IsEnum(DailyResultLineFormat)
format?: DailyResultLineFormat | null;
@ApiPropertyOptional({ default: true })
@IsOptional()
@IsBoolean()
visible?: boolean;
@ApiPropertyOptional({ default: false })
@IsOptional()
@IsBoolean()
bold?: boolean;
@ApiPropertyOptional({ default: false })
@IsOptional()
@IsBoolean()
shade?: boolean;
@ApiPropertyOptional({
    ...dailyResultJson,
    example: {
      sourceField: 'recBruta',
      distributionStrategy: 'PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT',
      vrDreTerms: [{ vrDreId: 6, multiplier: 1 }],
      vrExcludedAccountIds: [3435, 3430],
    },
    description:
      'vrExcludedAccountIds contém os códigos de contas ignorados nesta linha em todos os DREs vinculados.',
  })
@IsOptional()
sourceConfig?: unknown;
@ApiPropertyOptional({
    ...dailyResultJson,
    example: { terms: [{ lineKey: 'recBruta', multiplier: 1 }] },
  })
@IsOptional()
calculationConfig?: unknown;
@ApiPropertyOptional(dailyResultJson)
@IsOptional()
styleConfig?: unknown;
@ApiPropertyOptional({ type: 'integer', nullable: true })
@IsOptional()
@IsInt()
vrDreId?: number | null;
@ApiPropertyOptional({ type: 'integer', nullable: true })
@IsOptional()
@IsInt()
vrDreItemId?: number | null;
@ApiPropertyOptional({ type: String, nullable: true })
@IsOptional()
@IsString()
vrDreType?: string | null;
@ApiPropertyOptional({ type: String, nullable: true })
@IsOptional()
@IsString()
vrDreTotalizationType?: string | null;
@ApiPropertyOptional(dailyResultJson)
@IsOptional()
detailConfig?: unknown;
@ApiPropertyOptional({ default: true })
@IsOptional()
@IsBoolean()
active?: boolean;
}
```

## UpdateDailyResultLineConfigDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-config/dto/update-daily-result-line-config.dto.ts)

```ts
class UpdateDailyResultLineConfigDto extends PartialType(
  CreateDailyResultLineConfigDto,
) {

}
```

## DailyResultConsolidationConfirmDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-consolidation/dto/daily-result-consolidation-confirm.dto.ts)

```ts
class DailyResultConsolidationConfirmDto extends DailyResultConsolidationDryRunDto {

}
```

## DailyResultConsolidationDryRunDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-consolidation/dto/daily-result-consolidation-dry-run.dto.ts)

```ts
class DailyResultConsolidationDryRunDto  {
@ApiProperty({ example: '2026-03', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
@Matches(/^\d{4}-\d{2}(-\d{2})?$/)
month: string;
@ApiProperty({ type: 'integer', minimum: 0, example: 1 })
@IsInt()
@Min(0)
@Type(() => Number)
storeId: number;
@ApiPropertyOptional({
    type: String,
    description: 'Aceita lista ou texto separado por vírgulas. A confirmação recalcula todas as linhas diretas.',
    example: ['recBruta'],
    oneOf: [{ type: 'array', minItems: 1, items: { type: 'string' } }, { type: 'string' }],
  })
@IsOptional()
@IsArray()
@ArrayNotEmpty()
@Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (Array.isArray(value)) return value.map((item) => String(item));
    return String(value)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  })
lineIds?: string[];
}
```

## GetDailyResultEditValuesQueryDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-edit-values/dto/get-daily-result-edit-values.query.dto.ts)

```ts
class GetDailyResultEditValuesQueryDto  {
@ApiProperty({ example: '2026-05' })
@Matches(/^\d{4}-\d{2}(-\d{2})?$/)
month: string;
@ApiProperty({ example: 1 })
@IsInt()
@Min(0)
@Type(() => Number)
storeId: number;
}
```

## DailyResultEditValueChangeDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-edit-values/dto/update-daily-result-edit-values.dto.ts)

```ts
class DailyResultEditValueChangeDto  {
@ApiProperty({ type: 'integer', minimum: 0, example: 3 })
@IsInt()
@Min(0)
@Type(() => Number)
costCenterId: number;
@ApiPropertyOptional({ example: 'recBruta', nullable: true, description: 'Informe a linha configurada ou o campo direto.' })
@IsOptional()
@IsString()
lineId?: string;
@ApiPropertyOptional({ example: 'recBruta', nullable: true, description: 'Campo direto editável. Quando reconhecido com lineId, deve corresponder à origem da linha.' })
@IsOptional()
@IsString()
field?: string;
@ApiProperty({ example: 12500.45 })
@IsNumber()
@Type(() => Number)
value: number;
}
```

## UpdateDailyResultEditValuesDto

[Fonte](../../../apps/api/src/adm/dre/daily-result-edit-values/dto/update-daily-result-edit-values.dto.ts)

```ts
class UpdateDailyResultEditValuesDto  {
@ApiProperty({ example: '2026-05', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
@Matches(/^\d{4}-\d{2}(-\d{2})?$/)
month: string;
@ApiProperty({ type: 'integer', minimum: 0, example: 1 })
@IsInt()
@Min(0)
@Type(() => Number)
storeId: number;
@ApiProperty({ type: [DailyResultEditValueChangeDto], minItems: 1 })
@IsArray()
@ArrayNotEmpty()
@ValidateNested({ each: true })
@Type(() => DailyResultEditValueChangeDto)
changes: DailyResultEditValueChangeDto[];
}
```

## CreateMonthlyResultDto

[Fonte](../../../apps/api/src/adm/dre/dto/create-monthly-result.dto.ts)

```ts
class CreateMonthlyResultDto  {
@IsPositive()
@IsNumber()
@ApiProperty()
storeId: number;
@IsPositive()
@IsNumber()
@ApiProperty()
costCenterId: number;
@IsDateString()
@ApiProperty()
date: Date;
@IsNumber()
@ApiProperty()
recBruta: number;
@IsNumber()
@ApiProperty()
devolucao: number;
@IsNumber()
@ApiProperty()
imposto: number;
@IsNumber()
@ApiProperty()
custo: number;
@IsNumber()
@ApiProperty()
embalagem: number;
@IsNumber()
@ApiProperty()
quebra: number;
@IsNumber()
@ApiProperty()
recCom: number;
@IsNumber()
@ApiProperty()
despesaPessoal: number;
@IsNumber()
@ApiProperty()
despesaOperacional: number;
}
```

## GetCommercialRevenueQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-commercial-revenue.query.dto.ts)

```ts
class GetCommercialRevenueQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@IsOptional()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## GetConsolidatedDreQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-consolidated-dre.query.dto.ts)

```ts
class GetConsolidatedDreQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@IsOptional()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## GetCostCenterSalesQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-cost-center-sales.query.dto.ts)

```ts
class GetCostCenterSalesQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@IsOptional()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## GetCouponReturnQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-coupon-return.query.dto.ts)

```ts
class GetCouponReturnQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // suporta "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@IsOptional()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## GetLossAndConsumptionQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-loss-and-consumption.query.dto.ts)

```ts
class GetLossAndConsumptionQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsOptional()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
@ApiPropertyOptional({ description: 'Considerar valores negativos (default: usa parâmetro do sistema)' })
@IsOptional()
@IsBoolean()
@Transform(({ value }) => toBool(value))
considerNegativeValues?: boolean;
}
```

## GetNotConsolidatedDreQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-not-consolidated-dre.dto.ts)

```ts
class GetNotConsolidatedDreQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsOptional()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenterId=1&costCenterId=2" ou "?costCenterId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## GetPackagingCostQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-packaging-cost.query.dto.ts)

```ts
class GetPackagingCostQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsOptional()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## GetStoresSalesQueryDto

[Fonte](../../../apps/api/src/adm/dre/dto/get-store-sales.query.dto.ts)

```ts
class GetStoresSalesQueryDto  {
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?storeId=1&storeId=2" ou "?storeId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
storeId: number[];
@ApiProperty({ type: [Number], example: [1, 2, 5], description: 'IDs de centro de custo' })
@IsArray()
@ArrayNotEmpty()
@IsOptional()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    // aceita "?costCenerId=1&costCenerId=2" ou "?costCenerId=1,2"
    return String(value).split(',').map((v) => Number(v.trim()));
  })
costCenterId?: number[];
@ApiProperty({ example: '2025-05-01' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-10-26' })
@IsDateString()
finalDate: string;
}
```

## UpdateMonthlyResultDto

[Fonte](../../../apps/api/src/adm/dre/dto/update-monthly-result.dto.ts)

```ts
class UpdateMonthlyResultDto extends PartialType(CreateMonthlyResultDto) {

}
```

## GetMonthlyResultConsolidationsQueryDto

[Fonte](../../../apps/api/src/adm/dre/monthly-result-consolidations/dto/get-monthly-result-consolidations.query.dto.ts)

```ts
class GetMonthlyResultConsolidationsQueryDto  {
@ApiProperty({ example: '2026-01', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
@Matches(/^\d{4}-\d{2}(-\d{2})?$/)
initialMonth: string;
@ApiProperty({ example: '2026-05', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
@Matches(/^\d{4}-\d{2}(-\d{2})?$/)
finalMonth: string;
@ApiProperty({
    type: [Number],
    description: 'Aceita lista ou valores separados por vírgulas.',
    example: [1, 2, 5],
  })
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((item) => Number(item));
    return String(value)
      .split(',')
      .map((item) => Number(item.trim()));
  })
storeIds: number[];
}
```

## ReverseMonthlyResultConsolidationDto

[Fonte](../../../apps/api/src/adm/dre/monthly-result-consolidations/dto/reverse-monthly-result-consolidation.dto.ts)

```ts
class ReverseMonthlyResultConsolidationDto  {
@ApiProperty({ example: '2026-03', pattern: '^\\d{4}-\\d{2}(-\\d{2})?$' })
@Matches(/^\d{4}-\d{2}(-\d{2})?$/)
month: string;
@ApiProperty({ type: 'integer', minimum: 0, example: 1 })
@IsInt()
@Min(0)
@Type(() => Number)
storeId: number;
@ApiPropertyOptional({ nullable: true, example: 'Estorno solicitado pela conferência mensal' })
@IsOptional()
@IsString()
notes?: string;
}
```

## GetRecBrutaDetailsQueryDto

[Fonte](../../../apps/api/src/adm/dre/result-lines/dto/get-rec-bruta-details.query.dto.ts)

```ts
class GetRecBrutaDetailsQueryDto  {
@ApiProperty({ example: '2026-03-01', description: 'Data ISO inicial, inclusive. A consulta usa somente o dia informado.' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2026-03-31', description: 'Data ISO final, inclusive. A consulta usa somente o dia informado.' })
@IsDateString()
finalDate: string;
@ApiPropertyOptional({ type: [Number], example: [1, 5], description: 'IDs de loja em lista ou separados por vírgulas. Informe ao menos um ID positivo em storeIds ou storeId.' })
@IsOptional()
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => parseNumberArray(value))
storeIds?: number[];
@ApiPropertyOptional({ type: [Number], example: [1, 5], description: 'Nome legado, combinado com storeIds.' })
@IsOptional()
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => parseNumberArray(value))
storeId?: number[];
@ApiPropertyOptional({ type: [Number], example: [3, 8, 9], description: 'IDs de centros de custo em lista ou separados por vírgulas.' })
@IsOptional()
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => parseNumberArray(value))
costCenterIds?: number[];
@ApiPropertyOptional({ type: [Number], example: [3, 8, 9], description: 'Nome legado, combinado com costCenterIds.' })
@IsOptional()
@IsArray()
@ArrayNotEmpty()
@IsNumber({}, { each: true })
@Transform(({ value }) => parseNumberArray(value))
costCenterId?: number[];
}
```

## ApportionmentDto

[Fonte](../../../apps/api/src/adm/expenses/dto/create-expense.dto.ts)

```ts
class ApportionmentDto  {
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
costCenterId: number;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
storeId: number;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
percentage: number;
@ApiProperty()
@IsBoolean()
useParticipation: boolean;
}
```

## CreateExpenseDto

[Fonte](../../../apps/api/src/adm/expenses/dto/create-expense.dto.ts)

```ts
class CreateExpenseDto  {
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
storeId: number;
@ApiProperty({ example: "2026-01-15T00:00:00.000Z", description: 'ISO 8601. Uma data sem horário passa no DTO, mas o Prisma atual exige datetime na persistência.' })
@IsDateString()
date: string;
@ApiProperty()
@IsString()
description: string;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
value: number;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
expenseTypeId: number;
@ApiProperty({ type: [ApportionmentDto], description: 'Array exigido pelo DTO. O serviço o encaminha diretamente ao Prisma, que recusa apportionments com 500; não há gravação coordenada dos rateios.' })
@IsArray()
@ValidateNested({ each: true })
@Type(() => ApportionmentDto)
apportionments: ApportionmentDto[];
}
```

## ApportionmentDto

[Fonte](../../../apps/api/src/adm/expenses/dto/create-pre-expense.dto.ts)

```ts
class ApportionmentDto  {
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
costCenterId: number;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
storeId: number;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
percentage: number;
@ApiProperty()
@IsBoolean()
useParticipation: boolean;
}
```

## CreatePreExpenseDto

[Fonte](../../../apps/api/src/adm/expenses/dto/create-pre-expense.dto.ts)

```ts
class CreatePreExpenseDto  {
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
storeId: number;
@ApiProperty()
@IsString()
description: string;
@ApiProperty()
@IsNumber()
@IsPositive()
@Type(() => Number)
expenseTypeId: number;
@ApiProperty()
@IsBoolean()
isActived: boolean;
@ApiProperty({ type: [ApportionmentDto], description: 'Array exigido pelo DTO. O serviço o encaminha diretamente ao Prisma, que recusa apportionments com 500; não há gravação coordenada dos rateios.' })
@IsArray()
@ValidateNested({ each: true })
@Type(() => ApportionmentDto)
apportionments: ApportionmentDto[];
}
```

## UpdateExpenseDto

[Fonte](../../../apps/api/src/adm/expenses/dto/update-expense.dto.ts)

```ts
class UpdateExpenseDto extends PartialType(CreateExpenseDto) {

}
```

## UpdatePreExpenseDto

[Fonte](../../../apps/api/src/adm/expenses/dto/update-pre-expense.dto.ts)

```ts
class UpdatePreExpenseDto extends PartialType(CreatePreExpenseDto) {

}
```

## UpsertOkrTargetDto

[Fonte](../../../apps/api/src/adm/okr-compradores/dto/upsert-okr-target.dto.ts)

```ts
class UpsertOkrTargetDto  {
@IsInt()
mercadologico1: number;
@IsIn(["WEEKLY", "MONTHLY"])
periodType: "WEEKLY" | "MONTHLY";
@IsDateString()
referenceDate: string;
@IsNumber()
@Min(0)
@Max(100)
marginOnSale: number;
}
```

## AtualizarPrateleiraQueryDto

[Fonte](../../../apps/api/src/adm/ruptura/dto/atualizar-prateleira.query.dto.ts)

```ts
class AtualizarPrateleiraQueryDto  {
@ApiProperty({example: 1})
@Type(() => Number)
@IsNumber()
storeId: number;
@ApiProperty({ example: "2025-05-01" })
@IsDateString()
initialDate: string;
@ApiProperty({ example: "2025-10-26" })
@IsDateString()
finalDate: string;
}
```

## StockWriteOffBalanceDto

[Fonte](../../../apps/api/src/adm/stock-write-off/stock-write-off-balance.dto.ts)

```ts
class StockWriteOffBalanceDto  {
@Type(() => Number)
@IsInt()
@Min(0)
@Max(2147483647)
actorUserId: number;
@Type(() => Number)
@IsInt()
@Min(1)
@Max(2147483647)
storeId: number;
@Type(() => Number)
@IsInt()
@Min(1)
@Max(2147483647)
productId: number;
@Type(() => Number)
@IsInt()
@Min(1)
@Max(2147483647)
reasonId: number;
@IsString()
@Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
movementDate: string;
}
```

## VendaDiaDQueryDto

[Fonte](../../../apps/api/src/adm/venda-dia-d/dto/venda-dia-d.query.dto.ts)

```ts
class VendaDiaDQueryDto  {
@ApiProperty({
    type: [Number],
    example: [1, 5],
    description: "IDs de loja",
  })
@IsArray()
@ArrayNotEmpty()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map((v) => Number(v));
    return String(value)
      .split(",")
      .map((v) => Number(v.trim()));
  })
@IsInt({ each: true })
@Min(1, { each: true })
storeId: number[];
@ApiProperty({ example: "2026-01-01", description: "Data inicial (YYYY-MM-DD)" })
@IsDateString()
initialDate: string;
@ApiProperty({ example: "2026-01-31", description: "Data final (YYYY-MM-DD)" })
@IsDateString()
finalDate: string;
@ApiProperty({
    enum: VendaDiaDViewType,
    enumName: "VendaDiaDViewType",
    example: VendaDiaDViewType.Total,
    description: "Tipo de visualizacao do relatorio",
  })
@Transform(({ value }) => String(value).toLowerCase())
@IsEnum(VendaDiaDViewType)
viewType: VendaDiaDViewType;
}
```

## VendaDiariaCentroCustoQueryDto

[Fonte](../../../apps/api/src/adm/venda-diaria-centro-custo/dto/venda-diaria-centro-custo.query.dto.ts)

```ts
class VendaDiariaCentroCustoQueryDto  {
@ApiProperty({
    example: "2026-01-01",
    description: "Data inicial (YYYY-MM-DD)",
  })
@IsDateString()
initialDate: string;
@ApiProperty({
    example: "2026-01-31",
    description: "Data final (YYYY-MM-DD)",
  })
@IsDateString()
finalDate: string;
@ApiPropertyOptional({
    type: [Number],
    example: [1, 5],
    description: "IDs de loja",
  })
@IsOptional()
@IsArray()
@Transform(({ value, obj }) => parseNumberArray(value ?? obj.storeId))
@IsInt({ each: true })
@Min(1, { each: true })
storeIds?: number[];
@ApiPropertyOptional({
    type: [Number],
    example: [3, 8],
    description: "IDs de centro de custo. Use 0 para SEM CENTRO CUSTO.",
  })
@IsOptional()
@IsArray()
@Transform(({ value, obj }) => parseNumberArray(value ?? obj.costCenterId))
@IsInt({ each: true })
@Min(0, { each: true })
costCenterIds?: number[];
}
```

## AccountingReconcQueryDto

[Fonte](../../../apps/api/src/analysis/dto/accounting-reconc.query.dto.ts)

```ts
class AccountingReconcQueryDto  {
@ApiPropertyOptional({
    type: Number,
    isArray: true,
    description: "Lista de lojas. Pode repetir o parâmetro ou usar vírgula",
    example: [1, 5]
  })
@IsOptional()
@IsArray()
@Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'number') return [value];
    if (Array.isArray(value)) return value.map((v) => Number(v));
    if (typeof value === 'string') return value.split(',').map((v) => Number(v));
    return undefined;
  })
@IsNumber({}, { each: true })
storeIds?: number[];
@ApiPropertyOptional({ example: "2025-07-29" })
@IsDateString()
date: string;
@ApiProperty()
@IsString()
analysisCode: string;
@ApiPropertyOptional({ example: false })
@IsOptional()
@Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return false;
    if (typeof value === 'boolean') return value;
    return value === 'true' || value === true;
  })
@IsBoolean()
divergente?: boolean;
}
```

## AnalysisTypeQueryDto

[Fonte](../../../apps/api/src/analysis/dto/analysis-type.query.dto.ts)

```ts
class AnalysisTypeQueryDto  {
@ApiPropertyOptional({ example: "Conciliação Contábil" })
@IsOptional()
@IsString()
groupName?: string;
@ApiPropertyOptional({ example: true })
@IsOptional()
@Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value === 'true' || value === true;
  })
@IsBoolean()
active?: boolean;
@ApiPropertyOptional({ example: "conc_contab_aplicacao" })
@IsOptional()
@IsString()
code?: string;
}
```

## ArquivoAnaliseQueryDto

[Fonte](../../../apps/api/src/analysis/dto/arquivo-analise.query.dto.ts)

```ts
class ArquivoAnaliseQueryDto  {
@IsOptional()
@IsString()
storeIds?: string;
@ApiProperty({
    example: '2025-07-29T00:00:00.000Z',
    description: 'Data inicial em ISO 8601.',
  })
@IsDateString(
    {},
    { message: 'initialDate deve ser uma data valida em formato ISO 8601.' },
  )
initialDate: string;
@ApiProperty({
    example: '2025-07-31T23:59:59.999Z',
    description: 'Data final em ISO 8601.',
  })
@IsDateString(
    {},
    { message: 'finalDate deve ser uma data valida em formato ISO 8601.' },
  )
finalDate: string;
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
}
```

## DiferencaDiarioQueryDto

[Fonte](../../../apps/api/src/analysis/dto/diferenca-diario.query.dto.ts)

```ts
class DiferencaDiarioQueryDto  {
@ApiProperty({ type: [Number], example: [5, 7], description: 'Lista de IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map(Number);
    if (typeof value === 'string') return value.split(',').map((v) => Number(v.trim())).filter((v) => !Number.isNaN(v));
    return [];
  })
storeIds: number[];
@ApiProperty({ example: '2025-07-29', description: 'Data inicial (YYYY-MM-DD)' })
@IsDateString()
initialDate: string;
@ApiProperty({ example: '2025-07-31', description: 'Data final (YYYY-MM-DD)' })
@IsDateString()
finalDate: string;
}
```

## DiferencaNoDiaQueryDto

[Fonte](../../../apps/api/src/analysis/dto/diferenca-no-dia.query.dto.ts)

```ts
class DiferencaNoDiaQueryDto  {
@ApiProperty({ type: [Number], example: [5, 7], description: 'Lista de IDs de loja' })
@IsArray()
@ArrayNotEmpty()
@Transform(({ value }) => {
    if (Array.isArray(value)) return value.map(Number);
    if (typeof value === 'string') return value.split(',').map((v) => Number(v.trim())).filter((v) => !Number.isNaN(v));
    return [];
  })
storeIds: number[];
@ApiProperty({ example: '2025-07-29', description: 'Data (YYYY-MM-DD)' })
@IsDateString()
date: string;
}
```

## CreateSpedAnalysisGroupDto

[Fonte](../../../apps/api/src/analysis/dto/sped-analysis-group.dto.ts)

```ts
class CreateSpedAnalysisGroupDto  {
@ApiProperty({
    description: 'Codigo unico/slug do grupo de analises SPED.',
    example: 'c170',
  })
@IsString()
@MaxLength(80)
@Matches(/^[a-z0-9][a-z0-9_-]*$/i, {
    message:
      'code deve conter apenas letras, numeros, underline ou hifen, sem espacos.',
  })
code: string;
@ApiProperty({
    description: 'Nome exibido do grupo.',
    example: 'C170',
  })
@IsString()
@MaxLength(160)
name: string;
@ApiPropertyOptional({
    description: 'Descricao administrativa do grupo.',
    example: 'Validacoes item a item do registro C170.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
description?: string;
@ApiPropertyOptional({
    description: 'Estado operacional inicial do grupo.',
    example: true,
  })
@IsOptional()
@IsBoolean()
@ToBoolean()
active?: boolean;
@ApiPropertyOptional({
    description: 'Ordem de exibicao/execucao relativa do grupo.',
    example: 10,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
sortOrder?: number;
}
```

## UpdateSpedAnalysisGroupDto

[Fonte](../../../apps/api/src/analysis/dto/sped-analysis-group.dto.ts)

```ts
class UpdateSpedAnalysisGroupDto  {
@ApiPropertyOptional({
    description: 'Nome exibido do grupo.',
    example: 'C170',
  })
@IsOptional()
@IsString()
@MaxLength(160)
name?: string;
@ApiPropertyOptional({
    description: 'Descricao administrativa do grupo.',
    example: 'Validacoes item a item do registro C170.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
description?: string;
@ApiPropertyOptional({
    description: 'Ordem de exibicao/execucao relativa do grupo.',
    example: 20,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
sortOrder?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Reorganizacao dos grupos SPED',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## UpdateSpedAnalysisGroupActiveDto

[Fonte](../../../apps/api/src/analysis/dto/sped-analysis-group.dto.ts)

```ts
class UpdateSpedAnalysisGroupActiveDto  {
@ApiProperty({
    description: 'Ativa ou inativa o grupo.',
    example: false,
  })
@IsBoolean()
@ToBoolean()
active: boolean;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Grupo pausado para reorganizacao',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## CreateSpedRuleDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class CreateSpedRuleDto  {
@ApiProperty({
    description: 'Codigo unico da analise/regra SPED.',
    example: 'CFOP1406_CSTx60',
  })
@IsString()
@MaxLength(120)
@Matches(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, {
    message:
      'code deve conter apenas letras, numeros, ponto, underline ou hifen, sem espacos.',
  })
code: string;
@ApiProperty({
    description: 'Nome exibido da analise.',
    example: 'Uso e Consumo - CFOP 1406 CST Diferente de x60',
  })
@IsString()
@MaxLength(240)
name: string;
@ApiPropertyOptional({
    description: 'Descricao administrativa da analise.',
  })
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string;
@ApiPropertyOptional({
    description: 'Grupo configuravel da analise.',
    example: 1,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
groupId?: number | null;
@ApiPropertyOptional({
    description:
      'Origem da regra. Nesta etapa, CONFIGURABLE cria regras novas guiadas por DSL; FIXED_CODE guarda somente metadados.',
    enum: SpedRuleSource,
    example: SpedRuleSource.CONFIGURABLE,
  })
@IsOptional()
@IsEnum(SpedRuleSource)
source?: SpedRuleSource;
@ApiPropertyOptional({
    description: 'Tipo do motor. Nesta etapa, configuravel aceita ITEM_PREDICATE.',
    enum: SpedRuleKind,
    example: SpedRuleKind.ITEM_PREDICATE,
  })
@IsOptional()
@IsEnum(SpedRuleKind)
kind?: SpedRuleKind;
@ApiPropertyOptional({
    description: 'Severidade da analise.',
    enum: SpedRuleSeverity,
    example: SpedRuleSeverity.ERROR,
  })
@IsOptional()
@IsEnum(SpedRuleSeverity)
severity?: SpedRuleSeverity;
@ApiPropertyOptional({
    description: 'Ativa ou inativa a analise.',
    example: false,
  })
@IsOptional()
@IsBoolean()
@ToBoolean()
active?: boolean;
@ApiPropertyOptional({
    description: 'Modo operacional inicial.',
    enum: SpedRuleOperationalMode,
    example: SpedRuleOperationalMode.DISABLED,
  })
@IsOptional()
@IsEnum(SpedRuleOperationalMode)
operationalMode?: SpedRuleOperationalMode;
@ApiPropertyOptional({
    description:
      'Definicao inicial ITEM_PREDICATE. Se informada, resultDefinition tambem e obrigatoria.',
    type: Object,
  })
@IsOptional()
@IsObject()
definition?: Record<string, unknown>;
@ApiPropertyOptional({
    description:
      'Definicao dos campos de resultado/apontamento da versao inicial.',
    type: Object,
  })
@IsOptional()
@IsObject()
resultDefinition?: Record<string, unknown>;
@ApiPropertyOptional({
    description:
      'Publica imediatamente a versao inicial validada. Se falso, cria DRAFT.',
    example: false,
  })
@IsOptional()
@IsBoolean()
@ToBoolean()
publish?: boolean;
@ApiPropertyOptional({
    description: 'Ordem relativa de execucao/exibicao.',
    example: 170,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
executionOrder?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Cadastro inicial da nova analise parametrizada',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## UpdateSpedRuleDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class UpdateSpedRuleDto  {
@ApiPropertyOptional({
    description: 'Nome exibido da analise.',
  })
@IsOptional()
@IsString()
@MaxLength(240)
name?: string;
@ApiPropertyOptional({
    description: 'Descricao administrativa da analise.',
  })
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string;
@ApiPropertyOptional({
    description: 'Severidade da analise.',
    enum: SpedRuleSeverity,
  })
@IsOptional()
@IsEnum(SpedRuleSeverity)
severity?: SpedRuleSeverity;
@ApiPropertyOptional({
    description: 'Ordem relativa de execucao/exibicao.',
    example: 180,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
executionOrder?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## UpdateSpedRuleGroupDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class UpdateSpedRuleGroupDto  {
@ApiPropertyOptional({
    description: 'Novo grupo da analise. Envie null para remover o grupo.',
    example: 2,
    nullable: true,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
groupId?: number | null;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## DeleteSpedRuleDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class DeleteSpedRuleDto  {
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Analise substituida por regra parametrizada mais ampla',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## CreateSpedRuleDraftDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class CreateSpedRuleDraftDto  {
@ApiPropertyOptional({
    description:
      'Definicao ITEM_PREDICATE completa. code/kind/root/source fora do escopo serao rejeitados.',
    type: Object,
  })
@IsOptional()
@IsObject()
definition?: Record<string, unknown>;
@ApiPropertyOptional({
    description:
      'Grupo de condicoes limitado a campos whitelistados de C170. Sobrescreve definition.when.',
    type: Object,
  })
@IsOptional()
@IsObject()
when?: Record<string, unknown>;
@ApiPropertyOptional({
    description:
      'Mensagem do apontamento. Tambem atualiza automaticamente o campo de saida "erro".',
    example: 'CFOP 1406 exige CST = 060, mas encontrado {{C170.CST_ICMS}}',
  })
@IsOptional()
@IsString()
message?: string;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Ajuste de criterio em shadow mode',
  })
@IsOptional()
@IsString()
reason?: string;
}
```

## PublishSpedRuleVersionDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class PublishSpedRuleVersionDto  {
@ApiPropertyOptional({
    description:
      'Versao DRAFT a publicar. Se omitido, publica o draft mais recente.',
    example: 2,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
versionId?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Validado em arquivo de referencia',
  })
@IsOptional()
@IsString()
reason?: string;
}
```

## RollbackSpedRuleDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class RollbackSpedRuleDto  {
@ApiPropertyOptional({
    description:
      'Versao PUBLISHED alvo. Se omitido, usa a publicada anterior a atual.',
    example: 1,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
versionId?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Divergencia encontrada em shadow mode',
  })
@IsOptional()
@IsString()
reason?: string;
}
```

## UpdateSpedRuleActiveDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class UpdateSpedRuleActiveDto  {
@ApiProperty({
    description: 'Estado operacional da regra configuravel em shadow mode.',
    example: false,
  })
@IsBoolean()
@ToBoolean()
active: boolean;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Pausada para investigacao de divergencia',
  })
@IsOptional()
@IsString()
reason?: string;
}
```

## UpdateSpedRuleModeDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class UpdateSpedRuleModeDto  {
@ApiProperty({
    description:
      'Modo operacional da regra configuravel. CONFIGURABLE_OFFICIAL exige versao publicada e paridade recente.',
    enum: SpedRuleOperationalMode,
    example: SpedRuleOperationalMode.SHADOW,
  })
@IsEnum(SpedRuleOperationalMode)
mode: SpedRuleOperationalMode;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
    example: 'Promovida apos dry-run sem divergencias',
  })
@IsOptional()
@IsString()
reason?: string;
}
```

## CreateSpedRuleExceptionDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class CreateSpedRuleExceptionDto  {
@ApiProperty({
    description: 'Nome curto da excecao.',
    example: 'Itens internos sem apontamento',
  })
@IsString()
@MaxLength(160)
name: string;
@ApiPropertyOptional({
    description: 'Descricao administrativa da excecao.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
description?: string;
@ApiProperty({
    description:
      'Campo whitelistado para excecao da regra ITEM_PREDICATE ou LOOKUP_PREDICATE.',
    example: 'C170.COD_ITEM',
  })
@IsString()
field: string;
@ApiProperty({
    description:
      'Operador da excecao. Aliases como equals/notEquals/in/notIn/startsWith/contains tambem sao aceitos.',
    enum: ItemPredicateExceptionOperator,
    example: ItemPredicateExceptionOperator.EQ,
  })
@IsString()
operator: string;
@ApiPropertyOptional({
    description: 'Valor unico da excecao.',
    example: '12345',
  })
@IsOptional()
value?: string | number;
@ApiPropertyOptional({
    description: 'Lista de valores para IN/NOT_IN.',
    example: ['1406', '1407'],
  })
@IsOptional()
@IsArray()
values?: Array<string | number>;
@ApiPropertyOptional({
    description: 'Ativa ou inativa a excecao.',
    example: true,
  })
@IsOptional()
@IsBoolean()
@ToBoolean()
active?: boolean;
@ApiPropertyOptional({
    description: 'Ordem de avaliacao da excecao.',
    example: 0,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
order?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## UpdateSpedRuleExceptionDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class UpdateSpedRuleExceptionDto  {
@ApiPropertyOptional({
    description: 'Nome curto da excecao.',
  })
@IsOptional()
@IsString()
@MaxLength(160)
name?: string;
@ApiPropertyOptional({
    description: 'Descricao administrativa da excecao.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
description?: string;
@ApiPropertyOptional({
    description:
      'Campo whitelistado para excecao da regra ITEM_PREDICATE ou LOOKUP_PREDICATE.',
  })
@IsOptional()
@IsString()
field?: string;
@ApiPropertyOptional({
    description: 'Operador da excecao.',
    enum: ItemPredicateExceptionOperator,
  })
@IsOptional()
@IsString()
operator?: string;
@ApiPropertyOptional({
    description: 'Valor unico da excecao.',
  })
@IsOptional()
value?: string | number;
@ApiPropertyOptional({
    description: 'Lista de valores para IN/NOT_IN.',
  })
@IsOptional()
@IsArray()
values?: Array<string | number>;
@ApiPropertyOptional({
    description: 'Ativa ou inativa a excecao.',
  })
@IsOptional()
@IsBoolean()
@ToBoolean()
active?: boolean;
@ApiPropertyOptional({
    description: 'Ordem de avaliacao da excecao.',
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
order?: number;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## UpdateSpedRuleExceptionActiveDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class UpdateSpedRuleExceptionActiveDto  {
@ApiProperty({
    description: 'Ativa ou inativa a excecao.',
    example: false,
  })
@IsBoolean()
@ToBoolean()
active: boolean;
@ApiPropertyOptional({
    description: 'Motivo administrativo para auditoria.',
  })
@IsOptional()
@IsString()
@MaxLength(1000)
reason?: string;
}
```

## RunSpedRuleTestDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class RunSpedRuleTestDto  {
@ApiProperty({
    description: 'Arquivo SPED ja enviado que sera usado no dry-run.',
    example: 123,
  })
@Type(() => Number)
@IsInt()
@Min(1)
arquivoAnaliseId: number;
@ApiPropertyOptional({
    description:
      'Versao da regra a testar. Se omitida, usa o draft mais recente ou a versao atual publicada.',
    example: 456,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
versionId?: number;
}
```

## SpedRuleHistoryQueryDto

[Fonte](../../../apps/api/src/analysis/dto/sped-rule-admin.dto.ts)

```ts
class SpedRuleHistoryQueryDto  {
@ApiPropertyOptional({ example: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page?: number;
@ApiPropertyOptional({ example: 50 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
pageSize?: number;
}
```

## LoginDto

[Fonte](../../../apps/api/src/auth/dto/login.dto.ts)

```ts
class LoginDto  {
@IsOptional()
@IsString({ message: 'Login invalido' })
@IsNotEmpty({ message: 'O campo login e obrigatorio' })
@ApiProperty({
    required: false,
    description: 'E-mail ou login do usuario no VRMaster',
    example: 'joao.silva',
  })
login?: string;
@IsOptional()
@IsEmail({}, { message: 'E-mail invalido' })
@IsNotEmpty({ message: 'O campo E-mail e obrigatorio' })
@ApiProperty({
    required: false,
    description: 'Campo legado de e-mail',
    example: 'usuario@empresa.com',
  })
email?: string;
@IsString({ message: 'Senha invalida' })
@IsNotEmpty({ message: 'O campo senha e obrigatorio' })
@MinLength(6, { message: 'A senha deve ter no minimo 6 caracteres.' })
@ApiProperty()
password: string;
}
```

## IntegrationAuthorizationDto

[Fonte](../../../apps/api/src/auth/integrations/integration.dto.ts)

```ts
class IntegrationAuthorizationDto  {
@ApiProperty()
@IsString()
@Matches(/^[a-zA-Z0-9_-]{1,64}$/)
client_id: string;
@ApiProperty()
@IsString()
@Length(1, 2048)
redirect_uri: string;
@ApiProperty({
    description: "Valor aleatório vinculado à sessão do consumidor",
  })
@IsString()
@Matches(/^[a-zA-Z0-9_-]{32,256}$/)
state: string;
@ApiProperty({ description: "BASE64URL(SHA256(code_verifier))" })
@IsString()
@Matches(/^[a-zA-Z0-9_-]{43}$/)
code_challenge: string;
@ApiProperty({ enum: ["S256"] })
@IsIn(["S256"])
code_challenge_method: string;
}
```

## IntegrationTokenDto

[Fonte](../../../apps/api/src/auth/integrations/integration.dto.ts)

```ts
class IntegrationTokenDto  {
@ApiProperty()
@IsString()
@Matches(/^[a-zA-Z0-9_-]{43}$/)
code: string;
@ApiProperty()
@IsString()
@Length(1, 2048)
redirect_uri: string;
@ApiProperty()
@IsString()
@Matches(/^[a-zA-Z0-9._~-]{43,128}$/)
code_verifier: string;
}
```

## GoogleDriveBackupRestoreDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/google-drive-backup-restore.dto.ts)

```ts
class GoogleDriveBackupRestoreDto  {
@ApiProperty({
    description: "ID do arquivo de backup (.dump) no Google Drive.",
  })
@IsString()
fileId: string;
}
```

## GoogleDriveOauthExchangeDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/google-drive-oauth-exchange.dto.ts)

```ts
class GoogleDriveOauthExchangeDto  {
@ApiProperty({
    description: "Authorization code retornado pelo Google OAuth.",
  })
@IsString()
code: string;
@ApiProperty({
    description:
      "Mesma Redirect URI usada para gerar a URL de autorização OAuth.",
    example: "https://app.seudominio.com/configuracoes/acoesagendadas/jobs",
  })
@IsString()
redirectUri: string;
}
```

## GoogleDriveOauthUrlDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/google-drive-oauth-url.dto.ts)

```ts
class GoogleDriveOauthUrlDto  {
@ApiProperty({
    description:
      "Redirect URI que está registrada no OAuth Client do Google.",
    example: "https://app.seudominio.com/configuracoes/acoesagendadas/jobs",
  })
@IsString()
redirectUri: string;
@ApiPropertyOptional({
    description:
      "State opcional para correlacionar o retorno do OAuth no frontend.",
  })
@IsOptional()
@IsString()
state?: string;
}
```

## ReportScheduleParameterValueDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/report-email-schedule.dto.ts)

```ts
class ReportScheduleParameterValueDto  {
@IsEnum(ReportScheduleParameterMode)
mode: ReportScheduleParameterMode;
@IsOptional()
value?: unknown;
@IsOptional()
@IsInt()
@Min(0)
@Max(3650)
days?: number;
}
```

## CreateReportEmailScheduleDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/report-email-schedule.dto.ts)

```ts
class CreateReportEmailScheduleDto  {
@ApiProperty()
@IsString()
@MaxLength(160)
name: string;
@ApiPropertyOptional()
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string | null;
@IsUUID()
reportId: string;
@IsEnum(ReportEmailFormat)
format: ReportEmailFormat;
@IsObject()
parameterValues: Record<string, ReportScheduleParameterValueDto>;
@IsArray()
@ArrayMinSize(1)
@ArrayUnique()
@IsInt({ each: true })
recipientUserIds: number[];
@IsString()
@MaxLength(300)
subjectTemplate: string;
@IsString()
@MaxLength(10000)
bodyTemplate: string;
@IsOptional()
@IsBoolean()
enabled?: boolean;
@IsOptional()
@IsBoolean()
notificarSucesso?: boolean;
@IsOptional()
@IsBoolean()
notificarFalha?: boolean;
@IsEnum(ScriptScheduleType)
scheduleType: ScriptScheduleType;
@IsOptional()
@ValidateNested()
@Type(() => ReportScheduleCronDto)
cron?: ReportScheduleCronDto;
@IsOptional()
@ValidateNested()
@Type(() => ReportScheduleIntervalDto)
interval?: ReportScheduleIntervalDto;
@IsOptional()
@ValidateNested()
@Type(() => ReportScheduleDailyDto)
dailyAt?: ReportScheduleDailyDto;
@IsOptional()
@ValidateNested()
@Type(() => ReportScheduleWeeklyDto)
weeklyAt?: ReportScheduleWeeklyDto;
@IsOptional()
@IsInt()
@Min(1)
@Max(5)
maxAttempts?: number;
@IsOptional()
@IsInt()
@Min(1)
@Max(3600)
retryDelaySeconds?: number;
}
```

## UpdateReportEmailScheduleDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/report-email-schedule.dto.ts)

```ts
class UpdateReportEmailScheduleDto extends PartialType(
  CreateReportEmailScheduleDto,
) {

}
```

## PreviewReportEmailDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/report-email-schedule.dto.ts)

```ts
class PreviewReportEmailDto  {
@IsUUID()
reportId: string;
@IsObject()
parameterValues: Record<string, ReportScheduleParameterValueDto>;
@IsArray()
@ArrayMinSize(1)
@ArrayUnique()
@IsInt({ each: true })
recipientUserIds: number[];
@IsString()
@MaxLength(300)
subjectTemplate: string;
@IsString()
@MaxLength(10000)
bodyTemplate: string;
@IsOptional()
@IsString()
timezone?: string;
}
```

## RunNowDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/run-now.dto.ts)

```ts
class RunNowDto  {
@ApiPropertyOptional({ example: 'execucao manual para verificacao' })
@IsOptional()
@IsString()
reason?: string;
@ApiPropertyOptional({
    type: Object,
    example: { initialDate: '2026-04-01', finalDate: '2026-04-30' },
  })
@IsOptional()
@IsObject()
params?: Record<string, unknown>;
}
```

## UpdateCodeJobDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/update-code-job.dto.ts)

```ts
class UpdateCodeJobDto  {
@ApiPropertyOptional({ description: 'Ativar/Desativar job', example: true })
@IsOptional()
@IsBoolean()
@ToBoolean()
enabled?: boolean;
@ApiPropertyOptional({ description: 'Enviar notificacao quando o job executar com sucesso', example: false })
@IsOptional()
@IsBoolean()
@ToBoolean()
notificarSucesso?: boolean;
@ApiPropertyOptional({ description: 'Enviar notificacao quando o job falhar', example: false })
@IsOptional()
@IsBoolean()
@ToBoolean()
notificarFalha?: boolean;
@ApiPropertyOptional({ enum: ScriptScheduleType, example: ScriptScheduleType.CRON })
@IsOptional()
@IsEnum(ScriptScheduleType)
scheduleType?: ScriptScheduleType;
@ApiPropertyOptional({ type: CronScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => CronScheduleDto)
cron?: CronScheduleDto;
@ApiPropertyOptional({ type: IntervalScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => IntervalScheduleDto)
interval?: IntervalScheduleDto;
@ApiPropertyOptional({ type: DailyAtScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => DailyAtScheduleDto)
dailyAt?: DailyAtScheduleDto;
@ApiPropertyOptional({ type: WeeklyAtScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => WeeklyAtScheduleDto)
weeklyAt?: WeeklyAtScheduleDto;
@ApiPropertyOptional({ description: 'CRON direto (6 campos)', example: '0 */10 * * * *' })
@IsOptional()
@IsString()
cronExpression?: string;
@ApiPropertyOptional({ description: 'Intervalo direto (segundos)', example: 1800 })
@IsOptional()
@IsInt()
@Min(1)
intervalSeconds?: number;
@ApiPropertyOptional({ example: 'America/Sao_Paulo' })
@IsOptional()
@IsString()
timezone?: string;
}
```

## UpsertGoogleDriveBackupConfigDto

[Fonte](../../../apps/api/src/config/code-jobs/dto/upsert-google-drive-backup-config.dto.ts)

```ts
class UpsertGoogleDriveBackupConfigDto  {
@ApiPropertyOptional({
    description: "OAuth Client ID do Google (Drive API).",
  })
@IsOptional()
@IsString()
clientId?: string;
@ApiPropertyOptional({
    description: "OAuth Client Secret do Google (Drive API).",
  })
@IsOptional()
@IsString()
clientSecret?: string;
@ApiPropertyOptional({
    description: "ID da pasta do Google Drive onde os backups serão gravados.",
  })
@IsOptional()
@IsString()
folderId?: string;
@ApiPropertyOptional({
    description: "Refresh token OAuth 2.0 com acesso ao Google Drive.",
  })
@IsOptional()
@IsString()
refreshToken?: string;
}
```

## CreateDbScriptDto

[Fonte](../../../apps/api/src/config/db-scripts/dto/create-db-script.dto.ts)

```ts
class CreateDbScriptDto  {
@ApiProperty({ example: 'Testeee' })
@IsString()
@IsNotEmpty()
name: string;
@ApiPropertyOptional({ example: 'Teste.' })
@IsOptional()
@IsString()
description?: string;
@ApiProperty({
    description: 'SQL/PLpgSQL a executar',
    example: "DO $$ BEGIN RAISE NOTICE 'ok'; END $$ LANGUAGE plpgsql;",
  })
@IsString()
@IsNotEmpty()
sqlText: string;
@ApiPropertyOptional({ example: true })
@IsOptional()
@IsBoolean()
enabled?: boolean;
@ApiPropertyOptional({ example: false })
@IsOptional()
@IsBoolean()
notificarSucesso?: boolean;
@ApiPropertyOptional({ example: false })
@IsOptional()
@IsBoolean()
notificarFalha?: boolean;
@ApiPropertyOptional({ example: false })
@IsOptional()
@IsBoolean()
wrapInTransaction?: boolean;
@ApiPropertyOptional({ example: 'public' })
@IsOptional()
@IsString()
searchPath?: string;
@ApiPropertyOptional({ description: 'Timeout (segundos)', example: 600 })
@IsOptional()
@IsInt()
@Min(1)
timeoutSec?: number;
@ApiProperty({ enum: ScriptScheduleType, example: ScriptScheduleType.CRON })
@IsEnum(ScriptScheduleType)
scheduleType: ScriptScheduleType;
@ApiPropertyOptional({ type: CronScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => CronScheduleDto)
cron?: CronScheduleDto;
@ApiPropertyOptional({ type: IntervalScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => IntervalScheduleDto)
interval?: IntervalScheduleDto;
@ApiPropertyOptional({ type: DailyAtScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => DailyAtScheduleDto)
dailyAt?: DailyAtScheduleDto;
@ApiPropertyOptional({ type: WeeklyAtScheduleDto })
@IsOptional()
@ValidateNested()
@Type(() => WeeklyAtScheduleDto)
weeklyAt?: WeeklyAtScheduleDto;
}
```

## OkResponseDto

[Fonte](../../../apps/api/src/config/db-scripts/dto/ok-response.dto.ts)

```ts
class OkResponseDto  {
@ApiProperty({ example: true })
ok: boolean;
}
```

## RunNowDto

[Fonte](../../../apps/api/src/config/db-scripts/dto/run-now.dto.ts)

```ts
class RunNowDto  {
@IsOptional()
@IsString()
reason?: string;
}
```

## UpdateDbScriptDto

[Fonte](../../../apps/api/src/config/db-scripts/dto/update-db-script.dto.ts)

```ts
class UpdateDbScriptDto extends PartialType(CreateDbScriptDto) {

}
```

## UpdateParameterDto

[Fonte](../../../apps/api/src/config/parameters/dto/update-parameter.dto.ts)

```ts
class UpdateParameterDto  {
@ApiProperty({ type: String, minLength: 1, description: 'Valor textual obrigatório. INT exige um inteiro exato entre -9007199254740991 e 9007199254740991. DECIMAL mantém o texto recebido. Para segredos, oito asteriscos preservam o valor existente no destino escolhido. A máscara não cria um valor nem copia o global para uma loja.' })
@IsString()
@IsNotEmpty()
value: string;
@ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: MAX_STORE_ID, nullable: true, description: 'Omitido ou null seleciona GLOBAL. Para STORE, envie um número inteiro positivo no corpo.' })
@Expose()
@Transform(({ obj, value }) => {
      assertStoreField(obj);
      return value;
    }, { toClassOnly: true })
@IsOptional()
@IsInt()
@Min(1)
@Max(MAX_STORE_ID)
storeId?: number | null;
}
```

## UpdateUserPermissionDto

[Fonte](../../../apps/api/src/config/permissions/dto/update-user-permission.dto.ts)

```ts
class UpdateUserPermissionDto  {
@ApiProperty({
    type: "array",
    items: { type: "string", pattern: "\\S" },
    uniqueItems: true,
    description: "Códigos ativos distintos. Uma lista vazia não altera concessões.",
  })
@IsArray()
@ArrayUnique()
@IsString({ each: true })
@Matches(/\S/, { each: true })
permissionsCode: string[];
@ApiProperty({ description: "Use true para conceder e false para revogar." })
@IsBoolean()
enable: boolean;
@ApiPropertyOptional({
    type: "integer", minimum: 1, maximum: 2147483647, nullable: true,
    description: "Omitido ou null indica escopo global. Para uma loja, informe o ID positivo. A API também aceita uma string de dígitos decimais.",
  })
@IsOptional()
@Transform(({ value }: { value: unknown }) =>
    typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value,
  )
@IsInt()
@Min(1)
@Max(2147483647)
storeId?: number | null;
}
```

## CreateStoreDto

[Fonte](../../../apps/api/src/config/stores/dto/create-store.dto.ts)

```ts
class CreateStoreDto  {
@IsNumber()
@IsPositive()
@ApiProperty({ minimum: 0, exclusiveMinimum: true, description: 'Número positivo. A persistência utiliza um inteiro.' })
id: number;
@IsString()
@ApiProperty({ description: 'Descrição preservada como enviada, incluindo espaços ou texto vazio.' })
description: string;
@ApiProperty({ maxLength: 50 })
@MaxLength(50)
storeName: string;
@ApiProperty({ description: 'Texto único no PDT. A validação atual não exige formato de CNPJ.' })
@IsString()
cnpj: string;
@IsBoolean()
@ApiProperty()
activeStatus: boolean;
}
```

## UpdateStoreDto

[Fonte](../../../apps/api/src/config/stores/dto/update-store.dto.ts)

```ts
class UpdateStoreDto extends PartialType(CreateStoreDto) {
@ApiPropertyOptional({ type: String, nullable: true })
description?: string;
@ApiPropertyOptional({ type: String, nullable: true, maxLength: 50 })
storeName?: string;
@ApiPropertyOptional({ type: Boolean, nullable: true })
activeStatus?: boolean;
}
```

## ChangePasswordDto

[Fonte](../../../apps/api/src/config/users/dto/change-password.dto.ts)

```ts
class ChangePasswordDto  {
@ApiProperty({ minLength: 1, writeOnly: true, description: 'Senha atual, sem trim; comparada ao hash do próprio usuário.' })
@IsString()
@IsNotEmpty()
currentPassword: string;
@ApiProperty({ minLength: 6, writeOnly: true, description: 'Nova senha com pelo menos seis caracteres. O contrato atual permite repetição da senha e não remove espaços.' })
@IsString()
@IsNotEmpty()
@MinLength(6)
newPassword: string;
@ApiProperty({ minLength: 6, writeOnly: true, description: 'Deve ser exatamente igual à nova senha; divergência retorna 400.' })
@IsString()
@IsNotEmpty()
@MinLength(6)
confirmNewPassword: string;
}
```

## CreateUserDto

[Fonte](../../../apps/api/src/config/users/dto/create-user.dto.ts)

```ts
class CreateUserDto  {
@IsString()
@IsNotEmpty()
@ApiProperty()
name: string;
@IsString()
@IsEmail()
@IsNotEmpty()
@ApiProperty()
email: string;
@IsString()
@IsNotEmpty()
@MinLength(6)
@ApiProperty()
password: string;
@IsOptional()
@IsBoolean()
@ApiProperty({ required: false })
notifyCostCenterType?: boolean;
@IsOptional()
@IsBoolean()
@ApiProperty({ required: false, default: false })
recebeNotificacaoAcoesAgendadas?: boolean;
@IsOptional()
@IsBoolean()
@ApiProperty({ required: false, default: true })
activeStatus?: boolean;
@IsOptional()
@IsBoolean()
@ApiProperty({ required: false, default: true })
mobileEnabled?: boolean;
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@ApiPropertyOptional({
    required: false,
    nullable: true,
    description: "Codigo do usuario no VRMaster (ERP)",
    example: 123,
  })
codigoUsuarioVrMaster?: number | null;
}
```

## UpdateUserDto

[Fonte](../../../apps/api/src/config/users/dto/update-user.dto.ts)

```ts
class UpdateUserDto extends PartialType(CreateUserDto) {

}
```

## CreateDashboardDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class CreateDashboardDto  {
@Matches(/^[a-z][a-z0-9-]{2,79}$/)
key: string;
@IsString()
@IsNotEmpty()
@MaxLength(160)
name: string;
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string;
@IsEnum(DataDictionarySource)
dataSource: DataDictionarySource;
@IsOptional()
@IsBoolean()
controlAccess?: boolean;
}
```

## UpdateDashboardDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class UpdateDashboardDto  {
@IsOptional()
@IsString()
@IsNotEmpty()
@MaxLength(160)
name?: string;
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string;
@IsOptional()
@IsBoolean()
active?: boolean;
@IsOptional()
@IsBoolean()
controlAccess?: boolean;
}
```

## DashboardComponentDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardComponentDto  {
@Matches(/^[A-Za-z0-9_-]{1,80}$/)
key: string;
@IsString()
@MaxLength(160)
title: string;
@IsEnum(DashboardComponentType)
type: DashboardComponentType;
@IsInt()
@Min(0)
@Max(1000)
sortOrder: number;
@IsInt()
@Min(0)
@Max(11)
x: number;
@IsInt()
@Min(0)
@Max(10000)
y: number;
@IsInt()
@Min(1)
@Max(12)
width: number;
@IsInt()
@Min(80)
@Max(4000)
height: number;
@IsString()
@MaxLength(30000)
sqlText: string;
@IsString()
@MaxLength(20000)
text: string;
@IsArray()
@ArrayMaxSize(100)
@IsObject({ each: true })
fields: ReportFieldDefinition[];
@IsOptional()
@IsEnum(DataDictionarySource)
dataSource?: DataDictionarySource | null;
@IsOptional()
@IsObject()
tableConfig?: Partial<DashboardTableConfig>;
@IsOptional()
@IsObject()
textConfig?: Partial<DashboardTextConfig>;
@IsOptional()
@IsArray()
@ArrayMaxSize(1)
@IsObject({ each: true })
events?: DashboardComponentEvent[] | null;
}
```

## DashboardLevelArgumentDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardLevelArgumentDto  {
@Matches(/^[A-Za-z_][A-Za-z0-9_]{0,79}$/)
name: string;
@IsIn(DASHBOARD_LEVEL_ARGUMENT_TYPES)
type: DashboardLevelArgumentType;
@IsBoolean()
required: boolean;
}
```

## DashboardLevelDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardLevelDto  {
@Matches(/^[A-Za-z0-9_-]{1,80}$/)
key: string;
@IsString()
@IsNotEmpty()
@MaxLength(160)
name: string;
@IsInt()
@Min(0)
@Max(1000)
sortOrder: number;
@IsOptional()
@IsArray()
@ArrayMaxSize(30)
@ValidateNested({ each: true })
@Type(() => DashboardLevelArgumentDto)
arguments?: DashboardLevelArgumentDto[];
@IsArray()
@ArrayMaxSize(20)
@ValidateNested({ each: true })
@Type(() => DashboardComponentDto)
components: DashboardComponentDto[];
}
```

## SaveDashboardDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class SaveDashboardDto  {
@IsInt()
@Min(1)
revision: number;
@IsArray()
@ArrayMaxSize(30)
@IsObject({ each: true })
parameters: ReportParameterDefinition[];
@IsArray()
@ArrayMinSize(1)
@ArrayMaxSize(10)
@ValidateNested({ each: true })
@Type(() => DashboardLevelDto)
levels: DashboardLevelDto[];
}
```

## PublishDashboardDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class PublishDashboardDto  {
@IsInt()
@Min(1)
revision: number;
}
```

## DashboardQueryDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardQueryDto  {
@IsString()
@MaxLength(30000)
sqlText: string;
@IsOptional()
@IsEnum(DataDictionarySource)
dataSource?: DataDictionarySource | null;
@IsOptional()
@IsObject()
parameters?: Record<string, unknown>;
@IsOptional()
@Matches(/^[A-Za-z0-9_-]{1,80}$/)
levelKey?: string;
}
```

## DashboardBlockSortDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardBlockSortDto  {
@IsString()
@MaxLength(200)
field: string;
@IsIn(["asc", "desc"])
direction: "asc" | "desc";
}
```

## DashboardBlockFilterDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardBlockFilterDto  {
@IsString()
@MaxLength(200)
field: string;
@IsIn(["eq", "contains", "gte", "lte", "isNull", "in", "notIn"])
operator: "eq" | "contains" | "gte" | "lte" | "isNull" | "in" | "notIn";
@IsOptional()
value?: unknown;
@IsOptional()
@IsArray()
@ArrayMaxSize(1000)
values?: unknown[];
}
```

## DashboardBlocksDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardBlocksDto  {
@IsOptional()
@IsObject()
parameters?: Record<string, unknown>;
@IsInt()
@Min(0)
@Max(10000000)
offset: number;
@IsInt()
@Min(1)
@Max(500)
limit: number;
@IsOptional()
@IsUUID()
expectedVersionId?: string;
@IsOptional()
@ValidateNested()
@Type(() => DashboardBlockSortDto)
sort?: DashboardBlockSortDto;
@IsOptional()
@IsArray()
@ArrayMaxSize(20)
@ValidateNested({ each: true })
@Type(() => DashboardBlockFilterDto)
filters?: DashboardBlockFilterDto[];
}
```

## ExecuteDashboardDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class ExecuteDashboardDto  {
@IsOptional()
@IsObject()
parameters?: Record<string, unknown>;
@IsOptional()
@IsUUID()
expectedVersionId?: string;
}
```

## DashboardDistinctDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardDistinctDto extends ExecuteDashboardDto {
@IsString()
@MaxLength(200)
field: string;
@IsOptional()
@IsString()
@MaxLength(200)
search?: string;
@IsInt()
@Min(0)
@Max(10000000)
offset: number;
@IsInt()
@Min(1)
@Max(100)
limit: number;
@IsOptional()
@IsArray()
@ArrayMaxSize(20)
@ValidateNested({ each: true })
@Type(() => DashboardBlockFilterDto)
filters?: DashboardBlockFilterDto[];
}
```

## DashboardExportColumnDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardExportColumnDto  {
@IsString()
@MaxLength(200)
field: string;
@IsOptional()
@IsInt()
@Min(40)
@Max(10000)
width?: number;
}
```

## DashboardExportDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardExportDto extends ExecuteDashboardDto {
@IsIn(["XLSX", "PDF"])
format: "XLSX" | "PDF";
@IsOptional()
@ValidateNested()
@Type(() => DashboardBlockSortDto)
sort?: DashboardBlockSortDto;
@IsOptional()
@IsArray()
@ArrayMaxSize(20)
@ValidateNested({ each: true })
@Type(() => DashboardBlockFilterDto)
filters?: DashboardBlockFilterDto[];
@IsOptional()
@IsArray()
@ArrayMaxSize(100)
@ValidateNested({ each: true })
@Type(() => DashboardExportColumnDto)
columns?: DashboardExportColumnDto[];
}
```

## DashboardLauncherDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class DashboardLauncherDto  {
@IsString()
@IsNotEmpty()
@MaxLength(160)
label: string;
@IsString()
@IsNotEmpty()
@MaxLength(100)
parentMenuKey: string;
@IsIn(REPORT_LAUNCHER_ICON_KEYS)
iconKey: string;
@IsInt()
@Min(-10_000)
@Max(10_000)
sortOrder: number;
@IsBoolean()
enabled: boolean;
@IsOptional()
@IsObject()
parameterPreset?: Record<string, unknown>;
@IsArray()
@ArrayMaxSize(20)
@IsString({ each: true })
@MaxLength(80, { each: true })
keywords: string[];
}
```

## UpdateDashboardLauncherDto

[Fonte](../../../apps/api/src/dashboard-builder/dashboard.dto.ts)

```ts
class UpdateDashboardLauncherDto extends PartialType(
  DashboardLauncherDto,
) {

}
```

## DictionaryErrorResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryErrorResponse  {
@ApiProperty()
statusCode: number;
@ApiProperty({
    oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
  })
message: string | string[];
@ApiPropertyOptional()
error?: string;
}
```

## DictionaryFieldCount

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryFieldCount  {
@ApiProperty()
fields: number;
}
```

## DictionaryEntitySummaryResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryEntitySummaryResponse  {
@ApiProperty()
id: number;
@ApiProperty({ enum: DataDictionarySource })
source: DataDictionarySource;
@ApiProperty()
schemaName: string;
@ApiProperty()
objectName: string;
@ApiProperty({ enum: DataDictionaryObjectType })
objectType: DataDictionaryObjectType;
@ApiProperty()
label: string;
@ApiProperty({ nullable: true, type: String })
description: string | null;
@ApiProperty()
active: boolean;
@ApiProperty()
isPresent: boolean;
@ApiProperty({ nullable: true, type: String })
prismaModel: string | null;
@ApiProperty(schemaMetadataProperty)
schemaMetadata: DictionarySchemaMetadata | null;
@ApiProperty({ format: "date-time", type: String })
createdAt: string;
@ApiProperty({ format: "date-time", type: String })
updatedAt: string;
@ApiPropertyOptional({ type: DictionaryFieldCount })
_count?: DictionaryFieldCount;
}
```

## DictionaryFieldResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryFieldResponse  {
@ApiProperty()
id: number;
@ApiProperty()
entityId: number;
@ApiProperty()
columnName: string;
@ApiProperty()
label: string;
@ApiProperty({ nullable: true, type: String })
description: string | null;
@ApiProperty()
databaseType: string;
@ApiProperty({ enum: DataDictionaryLogicalType })
logicalType: DataDictionaryLogicalType;
@ApiProperty()
nullable: boolean;
@ApiProperty()
primaryKey: boolean;
@ApiProperty()
isPresent: boolean;
@ApiProperty()
sensitive: boolean;
@ApiProperty({ nullable: true, type: String })
prismaField: string | null;
@ApiProperty(schemaMetadataProperty)
schemaMetadata: DictionarySchemaMetadata | null;
@ApiProperty()
visible: boolean;
@ApiProperty()
searchable: boolean;
@ApiProperty()
filterable: boolean;
@ApiProperty()
sortable: boolean;
@ApiProperty({ nullable: true, type: String })
defaultFormat: string | null;
@ApiProperty()
displayOrder: number;
@ApiProperty({ format: "date-time", type: String })
createdAt: string;
@ApiProperty({ format: "date-time", type: String })
updatedAt: string;
}
```

## DictionaryEntityReference

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryEntityReference  {
@ApiProperty()
id: number;
@ApiProperty()
label: string;
@ApiProperty({ enum: DataDictionarySource })
source: DataDictionarySource;
}
```

## DictionaryFieldReference

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryFieldReference  {
@ApiProperty()
id: number;
@ApiProperty()
columnName: string;
@ApiProperty()
label: string;
}
```

## DictionaryFieldPair

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryFieldPair  {
@ApiProperty()
sourceColumnName: string;
@ApiProperty()
targetColumnName: string;
}
```

## DictionaryRelationResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryRelationResponse  {
@ApiProperty()
id: number;
@ApiProperty()
name: string;
@ApiProperty()
sourceEntityId: number;
@ApiProperty()
sourceFieldId: number;
@ApiProperty()
targetEntityId: number;
@ApiProperty()
targetFieldId: number;
@ApiProperty({ enum: DataDictionaryRelationType })
relationType: DataDictionaryRelationType;
@ApiProperty()
active: boolean;
@ApiProperty()
isPresent: boolean;
@ApiProperty({
    description:
      "Origem da relação; valores conhecidos: MANUAL, POSTGRES, PRISMA.",
  })
origin: string;
@ApiProperty({ nullable: true, type: String })
physicalKey: string | null;
@ApiProperty({ nullable: true, type: [DictionaryFieldPair] })
fieldPairs: | DictionaryFieldPair[]
    | null;
@ApiProperty({ type: DictionaryEntityReference })
sourceEntity: DictionaryEntityReference;
@ApiProperty({ type: DictionaryFieldReference })
sourceField: DictionaryFieldReference;
@ApiProperty({ type: DictionaryEntityReference })
targetEntity: DictionaryEntityReference;
@ApiProperty({ type: DictionaryFieldReference })
targetField: DictionaryFieldReference;
}
```

## DictionaryEntityDetailResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryEntityDetailResponse extends DictionaryEntitySummaryResponse {
@ApiProperty({ type: [DictionaryFieldResponse] })
fields: DictionaryFieldResponse[];
@ApiProperty({ type: [DictionaryRelationResponse] })
sourceRelations: DictionaryRelationResponse[];
@ApiProperty({ type: [DictionaryRelationResponse] })
targetRelations: DictionaryRelationResponse[];
}
```

## DictionarySyncResultResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionarySyncResultResponse  {
@ApiProperty()
entities: number;
@ApiProperty()
fields: number;
@ApiProperty()
relations: number;
@ApiProperty()
unavailableModels: number;
}
```

## DictionarySyncStatusResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionarySyncStatusResponse  {
@ApiProperty({ enum: ["idle", "running", "success", "error"] })
state: string;
@ApiProperty({ nullable: true, format: "date-time", type: String })
lastStartedAt: string | null;
@ApiProperty({ nullable: true, format: "date-time", type: String })
lastFinishedAt: string | null;
@ApiPropertyOptional({ type: DictionarySyncResultResponse })
result?: DictionarySyncResultResponse;
@ApiPropertyOptional()
error?: string;
}
```

## DictionaryObjectResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryObjectResponse  {
@ApiProperty()
schemaName: string;
@ApiProperty()
objectName: string;
@ApiProperty({ enum: DataDictionaryObjectType })
objectType: DataDictionaryObjectType;
}
```

## DictionaryPreviewFieldResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryPreviewFieldResponse  {
@ApiProperty()
columnName: string;
@ApiProperty()
databaseType: string;
@ApiProperty({ enum: DataDictionaryLogicalType })
logicalType: DataDictionaryLogicalType;
@ApiProperty()
nullable: boolean;
@ApiProperty()
primaryKey: boolean;
@ApiProperty()
displayOrder: number;
@ApiProperty()
suggestedLabel: string;
}
```

## DictionaryPreviewRelationResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryPreviewRelationResponse  {
@ApiProperty()
name: string;
@ApiProperty()
sourceSchemaName: string;
@ApiProperty()
sourceObjectName: string;
@ApiProperty()
targetSchemaName: string;
@ApiProperty()
targetObjectName: string;
@ApiProperty({ type: [DictionaryFieldPair] })
fieldPairs: DictionaryFieldPair[];
@ApiProperty({ enum: DataDictionaryRelationType })
relationType: DataDictionaryRelationType;
}
```

## DictionaryPreviewResponse

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary-response.dto.ts)

```ts
class DictionaryPreviewResponse extends DictionaryObjectResponse {
@ApiProperty({ enum: DataDictionarySource })
source: DataDictionarySource;
@ApiProperty()
suggestedLabel: string;
@ApiProperty({ type: [DictionaryPreviewFieldResponse] })
fields: DictionaryPreviewFieldResponse[];
@ApiPropertyOptional({ type: [DictionaryPreviewRelationResponse] })
relations?: DictionaryPreviewRelationResponse[];
}
```

## SourceQueryDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class SourceQueryDto  {
@ApiProperty({
    description:
      "Fonte de dados autorizada para introspecção ou consulta do catálogo.",
    enum: DataDictionarySource,
  })
@IsEnum(DataDictionarySource)
source: DataDictionarySource;
}
```

## ObjectsQueryDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class ObjectsQueryDto extends SourceQueryDto {
@ApiProperty({
    description: "Schema permitido pela configuração da fonte.",
    type: String,
    pattern: IDENTIFIER_PATTERN.source,
  })
@IsString()
@Matches(IDENTIFIER_PATTERN)
schemaName: string;
}
```

## IntrospectionPreviewDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class IntrospectionPreviewDto extends ObjectsQueryDto {
@ApiProperty({
    description: "Nome físico da tabela ou view na fonte.",
    type: String,
    pattern: IDENTIFIER_PATTERN.source,
  })
@IsString()
@Matches(IDENTIFIER_PATTERN)
objectName: string;
}
```

## ImportFieldOverrideDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class ImportFieldOverrideDto  {
@ApiProperty({
    description: "Nome físico de uma coluna detectada na fonte.",
    type: String,
    pattern: IDENTIFIER_PATTERN.source,
  })
@IsString()
@Matches(IDENTIFIER_PATTERN)
columnName: string;
@ApiPropertyOptional({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
@IsOptional()
@IsString()
@IsNotEmpty()
@MaxLength(200)
label?: string;
@ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 2000,
  })
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string | null;
@ApiPropertyOptional({
    description: "Tipo semântico usado pelos consumidores do catálogo.",
    enum: DataDictionaryLogicalType,
  })
@IsOptional()
@IsEnum(DataDictionaryLogicalType)
logicalType?: DataDictionaryLogicalType;
@ApiPropertyOptional({
    description:
      "Disponibilidade para apresentação; não libera campos sensíveis.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
visible?: boolean;
@ApiPropertyOptional({
    description: "Habilita uso em pesquisa quando permitido pelo domínio.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
searchable?: boolean;
@ApiPropertyOptional({
    description: "Habilita uso em filtros quando permitido pelo domínio.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
filterable?: boolean;
@ApiPropertyOptional({
    description: "Habilita ordenação quando permitido pelo domínio.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
sortable?: boolean;
@ApiPropertyOptional({
    description:
      "Formato customizado sugerido ao consumidor; null remove o formato.",
    type: String,
    nullable: true,
    maxLength: 100,
  })
@IsOptional()
@IsString()
@MaxLength(100)
defaultFormat?: string | null;
@ApiPropertyOptional({
    description: "Ordem de apresentação do campo, a partir de zero.",
    type: "integer",
    minimum: 0,
  })
@IsOptional()
@IsInt()
@Min(0)
displayOrder?: number;
}
```

## ImportDataDictionaryEntityDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class ImportDataDictionaryEntityDto extends IntrospectionPreviewDto {
@ApiProperty({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
@IsString()
@IsNotEmpty()
@MaxLength(200)
label: string;
@ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 4000,
  })
@IsOptional()
@IsString()
@MaxLength(4000)
description?: string | null;
@ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
active?: boolean;
@ApiPropertyOptional({
    description:
      "Ajustes dos campos detectados. A confirmação reconsulta a estrutura da fonte.",
    type: () => [ImportFieldOverrideDto],
  })
@IsOptional()
@IsArray()
@ValidateNested({ each: true })
@Type(() => ImportFieldOverrideDto)
fields?: ImportFieldOverrideDto[];
}
```

## ListDataDictionaryEntitiesDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class ListDataDictionaryEntitiesDto  {
@ApiPropertyOptional({
    description:
      "Fonte de dados autorizada para introspecção ou consulta do catálogo.",
    enum: DataDictionarySource,
  })
@IsOptional()
@IsEnum(DataDictionarySource)
source?: DataDictionarySource;
@ApiPropertyOptional({
    description: "Busca por rótulo, schema ou nome físico.",
    type: String,
    maxLength: 200,
  })
@IsOptional()
@IsString()
@MaxLength(200)
search?: string;
@ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
@IsOptional()
@Transform(({ value }) => {
    if (value === undefined || value === "") return undefined;
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return value;
  })
@IsBoolean()
active?: boolean;
}
```

## UpdateDataDictionaryEntityDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class UpdateDataDictionaryEntityDto  {
@ApiPropertyOptional({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
@IsOptional()
@IsString()
@IsNotEmpty()
@MaxLength(200)
label?: string;
@ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 4000,
  })
@IsOptional()
@IsString()
@MaxLength(4000)
description?: string | null;
@ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
active?: boolean;
}
```

## UpdateDataDictionaryFieldDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class UpdateDataDictionaryFieldDto  {
@ApiPropertyOptional({
    description: "Nome amigável apresentado na interface.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
@IsOptional()
@IsString()
@IsNotEmpty()
@MaxLength(200)
label?: string;
@ApiPropertyOptional({
    description:
      "Descrição semântica opcional; null remove a descrição customizada.",
    type: String,
    nullable: true,
    maxLength: 2000,
  })
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string | null;
@ApiPropertyOptional({
    description: "Tipo semântico usado pelos consumidores do catálogo.",
    enum: DataDictionaryLogicalType,
  })
@IsOptional()
@IsEnum(DataDictionaryLogicalType)
logicalType?: DataDictionaryLogicalType;
@ApiPropertyOptional({
    description:
      "Disponibilidade para apresentação; não libera campos sensíveis.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
visible?: boolean;
@ApiPropertyOptional({
    description: "Habilita uso em pesquisa quando permitido pelo domínio.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
searchable?: boolean;
@ApiPropertyOptional({
    description: "Habilita uso em filtros quando permitido pelo domínio.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
filterable?: boolean;
@ApiPropertyOptional({
    description: "Habilita ordenação quando permitido pelo domínio.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
sortable?: boolean;
@ApiPropertyOptional({
    description:
      "Formato customizado sugerido ao consumidor; null remove o formato.",
    type: String,
    nullable: true,
    maxLength: 100,
  })
@IsOptional()
@IsString()
@MaxLength(100)
defaultFormat?: string | null;
@ApiPropertyOptional({
    description: "Ordem de apresentação do campo, a partir de zero.",
    type: "integer",
    minimum: 0,
  })
@IsOptional()
@IsInt()
@Min(0)
displayOrder?: number;
}
```

## ListDataDictionaryRelationsDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class ListDataDictionaryRelationsDto  {
@ApiPropertyOptional({
    description: "Entidade cujas relações serão listadas.",
    type: "integer",
    minimum: 1,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
entityId?: number;
}
```

## CreateDataDictionaryRelationDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class CreateDataDictionaryRelationDto  {
@ApiProperty({
    description: "Nome da relação, único por entidade de origem.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
@IsString()
@IsNotEmpty()
@MaxLength(200)
name: string;
@ApiProperty({
    description: "Entidade de origem da relação.",
    type: "integer",
    minimum: 1,
  })
@IsInt()
@Min(1)
sourceEntityId: number;
@ApiProperty({
    description: "Campo da entidade de origem.",
    type: "integer",
    minimum: 1,
  })
@IsInt()
@Min(1)
sourceFieldId: number;
@ApiProperty({
    description: "Entidade de destino da relação.",
    type: "integer",
    minimum: 1,
  })
@IsInt()
@Min(1)
targetEntityId: number;
@ApiProperty({
    description: "Campo da entidade de destino.",
    type: "integer",
    minimum: 1,
  })
@IsInt()
@Min(1)
targetFieldId: number;
@ApiProperty({
    description: "Cardinalidade lógica da relação.",
    enum: DataDictionaryRelationType,
  })
@IsEnum(DataDictionaryRelationType)
relationType: DataDictionaryRelationType;
@ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
active?: boolean;
}
```

## UpdateDataDictionaryRelationDto

[Fonte](../../../apps/api/src/data-dictionary/dto/data-dictionary.dto.ts)

```ts
class UpdateDataDictionaryRelationDto  {
@ApiPropertyOptional({
    description: "Nome da relação, único por entidade de origem.",
    type: String,
    maxLength: 200,
    minLength: 1,
  })
@IsOptional()
@IsString()
@IsNotEmpty()
@MaxLength(200)
name?: string;
@ApiPropertyOptional({
    description: "Entidade de origem da relação.",
    type: "integer",
    minimum: 1,
  })
@IsOptional()
@IsInt()
@Min(1)
sourceEntityId?: number;
@ApiPropertyOptional({
    description: "Campo da entidade de origem.",
    type: "integer",
    minimum: 1,
  })
@IsOptional()
@IsInt()
@Min(1)
sourceFieldId?: number;
@ApiPropertyOptional({
    description: "Entidade de destino da relação.",
    type: "integer",
    minimum: 1,
  })
@IsOptional()
@IsInt()
@Min(1)
targetEntityId?: number;
@ApiPropertyOptional({
    description: "Campo da entidade de destino.",
    type: "integer",
    minimum: 1,
  })
@IsOptional()
@IsInt()
@Min(1)
targetFieldId?: number;
@ApiPropertyOptional({
    description: "Cardinalidade lógica da relação.",
    enum: DataDictionaryRelationType,
  })
@IsOptional()
@IsEnum(DataDictionaryRelationType)
relationType?: DataDictionaryRelationType;
@ApiPropertyOptional({
    description: "Ativação administrativa; não altera a existência física.",
    type: Boolean,
  })
@IsOptional()
@IsBoolean()
active?: boolean;
}
```

## AddDisplayMediaPlaylistItemDto

[Fonte](../../../apps/api/src/display-media/dto/add-display-media-playlist-item.dto.ts)

```ts
class AddDisplayMediaPlaylistItemDto  {
@ApiProperty({ format: "uuid" })
@IsUUID()
mediaId: string;
}
```

## CreateDisplayMediaPlaylistDto

[Fonte](../../../apps/api/src/display-media/dto/create-display-media-playlist.dto.ts)

```ts
class CreateDisplayMediaPlaylistDto  {
@ApiProperty({ example: "Ofertas da semana", minLength: 1, maxLength: 160 })
@Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
@IsString()
@MinLength(1)
@MaxLength(160)
title: string;
@ApiPropertyOptional({
    type: "integer",
    default: DISPLAY_MEDIA_DEFAULT_PLAYLIST_SECONDS,
    minimum: 1,
    maximum: DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS,
  })
@Type(() => Number)
@IsInt()
@Min(1)
@Max(DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS)
defaultDisplaySeconds: number;
}
```

## ListDisplayMediaPlaylistsQueryDto

[Fonte](../../../apps/api/src/display-media/dto/list-display-media-playlists.query.dto.ts)

```ts
class ListDisplayMediaPlaylistsQueryDto  {
@ApiPropertyOptional({ type: "integer", default: 1, minimum: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ type: "integer", default: 20, minimum: 1, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
}
```

## ListDisplayMediaQueryDto

[Fonte](../../../apps/api/src/display-media/dto/list-display-media.query.dto.ts)

```ts
class ListDisplayMediaQueryDto  {
@ApiPropertyOptional({ enum: DisplayMediaType })
@IsOptional()
@IsEnum(DisplayMediaType)
type?: DisplayMediaType;
@ApiPropertyOptional({ type: "integer", default: 1, minimum: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ type: "integer", default: 50, minimum: 1, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
}
```

## ReorderDisplayMediaPlaylistItemsDto

[Fonte](../../../apps/api/src/display-media/dto/reorder-display-media-playlist-items.dto.ts)

```ts
class ReorderDisplayMediaPlaylistItemsDto  {
@ApiProperty({
    type: "array",
    items: { type: "string", format: "uuid" },
    minItems: 1,
    uniqueItems: true,
    description:
      "Todos os IDs dos itens da playlist, exatamente uma vez, na ordem desejada.",
  })
@IsArray()
@ArrayNotEmpty()
@ArrayUnique()
@IsUUID(undefined, { each: true })
itemIds: string[];
}
```

## UpdateDisplayMediaPlaylistDto

[Fonte](../../../apps/api/src/display-media/dto/update-display-media-playlist.dto.ts)

```ts
class UpdateDisplayMediaPlaylistDto  {
@ApiPropertyOptional({ example: "Ofertas do fim de semana", minLength: 1, maxLength: 160 })
@IsOptional()
@Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
@IsString()
@MinLength(1)
@MaxLength(160)
title?: string;
@ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS,
  })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS)
defaultDisplaySeconds?: number;
}
```

## CreateProductListingDto

[Fonte](../../../apps/api/src/display-product-listing/dto/create-product-listing.dto.ts)

```ts
class CreateProductListingDto  {
@ApiProperty()
@Type(() => Number)
@IsInt()
@Min(1)
storeId: number;
@ApiProperty()
@Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
@IsString()
@MinLength(1)
@MaxLength(200)
description: string;
@ApiPropertyOptional({
    enum: DisplayProductListingStatus,
    default: DisplayProductListingStatus.ACTIVE,
  })
@IsOptional()
@IsEnum(DisplayProductListingStatus)
status: DisplayProductListingStatus;
}
```

## GetProductListingQueryDto

[Fonte](../../../apps/api/src/display-product-listing/dto/get-product-listing.query.dto.ts)

```ts
class GetProductListingQueryDto  {
@ApiPropertyOptional({
    default: true,
    description:
      "Defina como false para obter somente o resumo sem carregar produtos do VRMaster",
  })
@IsOptional()
@Transform(({ value }) => parseBoolean(value))
@IsBoolean()
includeProducts: boolean;
}
```

## ListProductListingsQueryDto

[Fonte](../../../apps/api/src/display-product-listing/dto/list-product-listings.query.dto.ts)

```ts
class ListProductListingsQueryDto  {
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
storeId?: number;
@ApiPropertyOptional({ enum: DisplayProductListingStatus })
@IsOptional()
@IsEnum(DisplayProductListingStatus)
status?: DisplayProductListingStatus;
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) =>
    typeof value === "string" ? value.trim() || undefined : value,
  )
@IsString()
@MaxLength(160)
description?: string;
@ApiPropertyOptional({ default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
}
```

## ListMerchandisingQueryDto

[Fonte](../../../apps/api/src/display-product-listing/dto/merchandising.query.dto.ts)

```ts
class ListMerchandisingQueryDto  {
@ApiProperty()
@Type(() => Number)
@IsInt()
@Min(1)
storeId: number;
@ApiProperty({ minimum: 1, maximum: 5 })
@Type(() => Number)
@IsInt()
@Min(1)
@Max(5)
level: number;
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
merchandising1?: number;
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
merchandising2?: number;
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
merchandising3?: number;
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
merchandising4?: number;
}
```

## ProductFilterDto

[Fonte](../../../apps/api/src/display-product-listing/dto/product-filter.dto.ts)

```ts
class ProductFilterDto  {
@ApiProperty({ description: "ID da loja no PDT Connect/VRMaster" })
@Type(() => Number)
@IsInt()
@Min(1)
storeId: number;
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
productId?: number;
@ApiPropertyOptional({
    description: "Código de barras tratado como texto, preservando zeros",
  })
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@Matches(/^\d+$/)
@MaxLength(64)
barcode?: string;
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@MaxLength(160)
description?: string;
@ApiPropertyOptional({
    type: [String],
    example: ["1.2", "3.4.5"],
    description: "Um ou mais caminhos hierárquicos, do mercadológico 1 ao 5",
  })
@IsOptional()
@Transform(({ value }) => parseStringArray(value))
@IsArray()
@ArrayMaxSize(50)
@Matches(/^\d+(?:\.\d+){0,4}$/, { each: true })
merchandisingPaths?: string[];
}
```

## ProductListingItemsBatchDto

[Fonte](../../../apps/api/src/display-product-listing/dto/product-listing-items.dto.ts)

```ts
class ProductListingItemsBatchDto  {
@ApiProperty({
    type: "array",
    items: { type: "integer", minimum: 1, maximum: 2_147_483_647 },
    minItems: 1,
    maxItems: 1000,
    uniqueItems: true,
  })
@Transform(({ value }) => parseProductIds(value))
@IsArray()
@ArrayMinSize(1)
@ArrayMaxSize(1000)
@ArrayUnique()
@IsInt({ each: true })
@Min(1, { each: true })
@Max(2_147_483_647, { each: true })
productIds: number[];
}
```

## UpdateProductListingHighlightDto

[Fonte](../../../apps/api/src/display-product-listing/dto/product-listing-items.dto.ts)

```ts
class UpdateProductListingHighlightDto  {
@ApiProperty()
@IsBoolean()
highlight: boolean;
}
```

## SearchDisplayProductsQueryDto

[Fonte](../../../apps/api/src/display-product-listing/dto/search-products.query.dto.ts)

```ts
class SearchDisplayProductsQueryDto extends ProductFilterDto {
@ApiPropertyOptional({
    description: "Listagem usada para informar seleção e destaque atuais",
  })
@IsOptional()
@IsUUID()
listingId?: string;
@ApiPropertyOptional({
    default: false,
    description: "Retorna somente produtos já selecionados na listagem",
  })
@IsOptional()
@Transform(({ value }) => parseBoolean(value))
@IsBoolean()
selectedOnly?: boolean;
@ApiPropertyOptional({ default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ default: 50, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
}
```

## UpdateProductListingDto

[Fonte](../../../apps/api/src/display-product-listing/dto/update-product-listing.dto.ts)

```ts
class UpdateProductListingDto  {
@ApiPropertyOptional()
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
storeId?: number;
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
@IsString()
@MinLength(1)
@MaxLength(200)
description?: string;
@ApiPropertyOptional({ enum: DisplayProductListingStatus })
@IsOptional()
@IsEnum(DisplayProductListingStatus)
status?: DisplayProductListingStatus;
@ApiPropertyOptional({
    description: "Confirma a remoção dos produtos ao trocar a loja da listagem",
  })
@IsOptional()
@IsBoolean()
clearProductsOnStoreChange?: boolean;
}
```

## CreateDisplayPlaylistAssignmentDto

[Fonte](../../../apps/api/src/display/dto/create-display-playlist-assignment.dto.ts)

```ts
class CreateDisplayPlaylistAssignmentDto  {
@IsUUID()
@ApiProperty({ format: "uuid" })
playlistId: string;
@IsOptional()
@IsBoolean()
@ApiPropertyOptional({ type: Boolean, default: true, nullable: true })
active?: boolean;
@ValidateNested()
@Type(() => DisplayPlaylistScheduleDto)
@ApiProperty({ type: DisplayPlaylistScheduleDto })
schedule: DisplayPlaylistScheduleDto;
}
```

## CreateDisplayProductListingAssignmentDto

[Fonte](../../../apps/api/src/display/dto/create-display-product-listing-assignment.dto.ts)

```ts
class CreateDisplayProductListingAssignmentDto  {
@IsUUID()
@ApiProperty({ format: "uuid" })
listingId: string;
@IsOptional()
@IsBoolean()
@ApiPropertyOptional({ type: Boolean, default: true, nullable: true })
active?: boolean;
}
```

## CreateDisplayDto

[Fonte](../../../apps/api/src/display/dto/create-display.dto.ts)

```ts
class CreateDisplayDto  {
@Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
@IsString()
@MinLength(1)
@MaxLength(120)
@ApiProperty({ example: "TV Açougue 01", minLength: 1, maxLength: 120 })
name: string;
}
```

## DisplayHeartbeatDto

[Fonte](../../../apps/api/src/display/dto/display-heartbeat.dto.ts)

```ts
class DisplayHeartbeatDto  {
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DeviceTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => DeviceTelemetryDto)
device?: DeviceTelemetryDto;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ApplicationTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => ApplicationTelemetryDto)
application?: ApplicationTelemetryDto;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ScreenTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => ScreenTelemetryDto)
screen?: ScreenTelemetryDto;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(StorageTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => StorageTelemetryDto)
storage?: StorageTelemetryDto;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(MemoryTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => MemoryTelemetryDto)
memory?: MemoryTelemetryDto;
@ApiPropertyOptional({ type: String, nullable: true, format: "date-time" })
@IsOptional()
@IsDateString()
lastConfigurationSyncAt?: string | null;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(DisplayErrorTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => DisplayErrorTelemetryDto)
lastError?: DisplayErrorTelemetryDto | null;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(ContentTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => ContentTelemetryDto)
content?: ContentTelemetryDto;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(PlayerTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => PlayerTelemetryDto)
player?: PlayerTelemetryDto | null;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(WeatherTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => WeatherTelemetryDto)
weather?: WeatherTelemetryDto | null;
@ApiPropertyOptional({
    type: Object,
    oneOf: [
      { $ref: getSchemaPath(UpdaterTelemetryDto) },
      { type: "object", nullable: true, enum: [null] },
    ],
  })
@IsOptional()
@ValidateNested()
@Type(() => UpdaterTelemetryDto)
updater?: UpdaterTelemetryDto | null;
}
```

## DisplayPairingStatusQueryDto

[Fonte](../../../apps/api/src/display/dto/display-pairing-status.query.dto.ts)

```ts
class DisplayPairingStatusQueryDto  {
@Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
@IsUUID()
@ApiProperty({ format: "uuid" })
deviceIdentifier: string;
}
```

## DisplayPlaylistScheduleDto

[Fonte](../../../apps/api/src/display/dto/display-playlist-schedule.dto.ts)

```ts
class DisplayPlaylistScheduleDto  {
@IsEnum(DisplayPlaylistScheduleType)
@ApiProperty({ enum: DisplayPlaylistScheduleType })
type: DisplayPlaylistScheduleType;
@IsOptional()
@Matches(LOCAL_DATE_TIME_PATTERN)
@ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_TIME_PATTERN.source, example: "2026-09-06T12:00" })
specificStartLocal?: string;
@IsOptional()
@Matches(LOCAL_DATE_TIME_PATTERN)
@ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_TIME_PATTERN.source, example: "2026-09-09T15:00" })
specificEndLocal?: string;
@IsOptional()
@IsArray()
@ArrayMinSize(1)
@ArrayMaxSize(7)
@ArrayUnique()
@IsInt({ each: true })
@Min(1, { each: true })
@Max(7, { each: true })
@ApiPropertyOptional({
    type: "array",
    items: { type: "integer", minimum: 1, maximum: 7 },
    nullable: true,
    minItems: 1,
    maxItems: 7,
    uniqueItems: true,
    example: [1, 3, 5],
    description: "ISO: 1=segunda, 7=domingo",
  })
weekdays?: number[];
@IsOptional()
@Matches(LOCAL_TIME_PATTERN)
@ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_TIME_PATTERN.source, example: "08:00" })
dailyStartTime?: string;
@IsOptional()
@Matches(LOCAL_TIME_PATTERN)
@ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_TIME_PATTERN.source, example: "18:00" })
dailyEndTime?: string;
@IsOptional()
@Matches(LOCAL_DATE_PATTERN)
@ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_PATTERN.source, example: "2026-09-06" })
validFromLocalDate?: string;
@IsOptional()
@Matches(LOCAL_DATE_PATTERN)
@ApiPropertyOptional({ type: String, nullable: true, pattern: LOCAL_DATE_PATTERN.source, example: "2026-09-30" })
validUntilLocalDate?: string;
}
```

## InitiateDisplayPairingDto

[Fonte](../../../apps/api/src/display/dto/initiate-display-pairing.dto.ts)

```ts
class InitiateDisplayPairingDto  {
@Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
@IsUUID()
@ApiProperty({
    format: "uuid",
    description: "Identificador persistente e unico da instalacao do Display.",
  })
deviceIdentifier: string;
}
```

## LinkDisplayDto

[Fonte](../../../apps/api/src/display/dto/link-display.dto.ts)

```ts
class LinkDisplayDto extends LookupDisplayPairingDto {

}
```

## ListAvailableDisplayProductListingsQueryDto

[Fonte](../../../apps/api/src/display/dto/list-available-display-product-listings.query.dto.ts)

```ts
class ListAvailableDisplayProductListingsQueryDto  {
@ApiPropertyOptional({ maxLength: 160, description: "Trecho da descrição, sem distinção entre maiúsculas e minúsculas." })
@IsOptional()
@Transform(({ value }) =>
    typeof value === "string" ? value.trim() || undefined : value,
  )
@IsString()
@MaxLength(160)
description?: string;
@ApiPropertyOptional({ type: "integer", minimum: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ type: "integer", minimum: 1, default: 10, maximum: 50 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(50)
pageSize: number;
}
```

## LookupDisplayPairingDto

[Fonte](../../../apps/api/src/display/dto/lookup-display-pairing.dto.ts)

```ts
class LookupDisplayPairingDto  {
@Transform(({ value }) =>
    typeof value === "string"
      ? value.toUpperCase().replace(/[\s-]/g, "")
      : value,
  )
@IsString()
@Length(6, 6)
@Matches(/^[A-HJ-NP-Z2-9]{6}$/, {
    message: "O codigo de vinculacao deve possuir seis caracteres validos.",
  })
@ApiProperty({
    example: "ABC-234",
    description: "Seis caracteres após remover espaços e hífens e converter para maiúsculas.",
  })
code: string;
}
```

## ReorderDisplayPlaylistAssignmentsDto

[Fonte](../../../apps/api/src/display/dto/reorder-display-playlist-assignments.dto.ts)

```ts
class ReorderDisplayPlaylistAssignmentsDto  {
@IsArray()
@ArrayMinSize(1)
@ArrayUnique()
@IsUUID("4", { each: true })
@ApiProperty({
    type: "array",
    items: { type: "string", format: "uuid" },
    minItems: 1,
    uniqueItems: true,
    description: "UUIDs v4 de todas as associações atuais na ordem desejada.",
  })
assignmentIds: string[];
}
```

## ReorderDisplayProductListingAssignmentsDto

[Fonte](../../../apps/api/src/display/dto/reorder-display-product-listing-assignments.dto.ts)

```ts
class ReorderDisplayProductListingAssignmentsDto  {
@IsArray()
@ArrayMinSize(1)
@ArrayUnique()
@IsUUID("4", { each: true })
@ApiProperty({
    type: "array",
    items: { type: "string", format: "uuid" },
    minItems: 1,
    uniqueItems: true,
    description: "UUIDs v4 de todos os vínculos atuais na ordem desejada.",
  })
assignmentIds: string[];
}
```

## ToggleDisplayPlaylistAssignmentDto

[Fonte](../../../apps/api/src/display/dto/toggle-display-playlist-assignment.dto.ts)

```ts
class ToggleDisplayPlaylistAssignmentDto  {
@IsBoolean()
@ApiProperty()
active: boolean;
}
```

## ToggleDisplayProductListingAssignmentDto

[Fonte](../../../apps/api/src/display/dto/toggle-display-product-listing-assignment.dto.ts)

```ts
class ToggleDisplayProductListingAssignmentDto  {
@IsBoolean()
@ApiProperty()
active: boolean;
}
```

## UnlinkDisplayDto

[Fonte](../../../apps/api/src/display/dto/unlink-display.dto.ts)

```ts
class UnlinkDisplayDto  {
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ type: "integer", example: 1, minimum: 1 })
expectedCredentialVersion: number;
}
```

## UpdateDisplayConfigurationDto

[Fonte](../../../apps/api/src/display/dto/update-display-configuration.dto.ts)

```ts
class UpdateDisplayConfigurationDto  {
@Transform(trim)
@IsString()
@MinLength(1)
@MaxLength(120)
@ApiProperty({ example: "TV Padaria", minLength: 1, maxLength: 120 })
name: string;
@Type(() => Number)
@IsOptional()
@IsInt()
@Min(1)
@ApiPropertyOptional({ type: "integer", example: 1, nullable: true, minimum: 1 })
storeId?: number | null;
@Transform(({ value }) =>
    typeof value === "string" ? value.trim().toUpperCase() : value,
  )
@IsOptional()
@IsString()
@Matches(/^[A-Z]{2}$/)
@IsIn(BRAZIL_STATE_CODES)
@ApiPropertyOptional({ type: String, example: "SP", nullable: true })
locationState?: string | null;
@Type(() => Number)
@IsOptional()
@IsInt()
@Min(1_000_000)
@Max(9_999_999)
@ApiPropertyOptional({ type: "integer", example: 3550308, nullable: true, minimum: 1_000_000, maximum: 9_999_999 })
locationCityCode?: number | null;
@Transform(trimNullable)
@IsOptional()
@IsString()
@MinLength(1)
@MaxLength(120)
@ApiPropertyOptional({ type: String, example: "São Paulo", nullable: true, maxLength: 120 })
locationCityName?: string | null;
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ type: "integer", example: 15, minimum: 1 })
listTransitionSeconds: number;
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ type: "integer", example: 10, minimum: 1 })
promoTransitionSeconds: number;
@IsEnum(DisplayTheme)
@ApiProperty({ enum: DisplayTheme, example: DisplayTheme.DEFAULT })
theme: DisplayTheme;
@Transform(trimNullable)
@IsOptional()
@IsString()
@MaxLength(280)
@ApiPropertyOptional({ type: String, nullable: true, maxLength: 280 })
footerText?: string | null;
@IsBoolean()
@ApiProperty({ example: false })
verticalLayout: boolean;
@IsBoolean()
@ApiProperty({ example: true })
showLogo: boolean;
@IsBoolean()
@ApiProperty({ example: false })
promotionalOnly: boolean;
@IsBoolean()
@ApiProperty({ example: false })
showNews: boolean;
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ type: "integer", example: 1, minimum: 1 })
expectedConfigurationRevision: number;
}
```

## UpdateDisplayPlaylistAssignmentDto

[Fonte](../../../apps/api/src/display/dto/update-display-playlist-assignment.dto.ts)

```ts
class UpdateDisplayPlaylistAssignmentDto  {
@ValidateNested()
@Type(() => DisplayPlaylistScheduleDto)
@ApiProperty({ type: DisplayPlaylistScheduleDto })
schedule: DisplayPlaylistScheduleDto;
}
```

## TestEmailDto

[Fonte](../../../apps/api/src/email/dto/test-email.dto.ts)

```ts
class TestEmailDto  {
@ApiProperty({ example: 'destinatario@empresa.com.br' })
@IsEmail({}, { message: 'E-mail de destino invalido' })
@IsNotEmpty({ message: 'E-mail de destino e obrigatorio' })
to: string;
}
```

## FluxoMensalQueryDto

[Fonte](../../../apps/api/src/financeiro/fluxo-mensal/dto/fluxo-mensal.query.dto.ts)

```ts
class FluxoMensalQueryDto  {
@ApiPropertyOptional({
    type: [Number],
    example: [1, 2, 3],
    description:
      "IDs das lojas. Aceita valores repetidos ou separados por virgula.",
  })
@Transform(({ value }) => parseStoreIds(value))
@ValidateIf(
    (object: FluxoMensalQueryDto, value: unknown) =>
      value !== undefined || object.storeId === undefined,
  )
@IsArray({ message: "storeIds deve ser uma lista de lojas." })
@ArrayNotEmpty({ message: "Informe pelo menos uma loja em storeIds." })
@IsInt({
    each: true,
    message: "Todos os valores de storeIds devem ser numeros inteiros.",
  })
@Min(1, {
    each: true,
    message: "Todos os valores de storeIds devem ser maiores que zero.",
  })
storeIds?: number[];
@ApiPropertyOptional({
    example: 1,
    description: "ID de loja legado. Use storeIds em novas integracoes.",
    deprecated: true,
  })
@IsOptional()
@Transform(({ value }) => Number(value))
@IsInt({ message: "storeId deve ser um numero inteiro." })
@Min(1, { message: "storeId deve ser maior que zero." })
storeId?: number;
@ApiProperty({
    example: "2026-02-04",
    description: "Data inicial no formato YYYY-MM-DD",
  })
@IsNotEmpty({ message: "initialDate e obrigatorio." })
@Matches(ISO_DATE_ONLY_REGEX, {
    message: "initialDate deve estar no formato YYYY-MM-DD.",
  })
initialDate: string;
@ApiProperty({
    example: "2026-02-19",
    description: "Data final no formato YYYY-MM-DD",
  })
@IsNotEmpty({ message: "finalDate e obrigatorio." })
@Matches(ISO_DATE_ONLY_REGEX, {
    message: "finalDate deve estar no formato YYYY-MM-DD.",
  })
finalDate: string;
}
```

## FluxoRealQueryDto

[Fonte](../../../apps/api/src/financeiro/fluxo-real/dto/fluxo-real.query.dto.ts)

```ts
class FluxoRealQueryDto implements FluxoFilters {
@ApiProperty({
    type: [Number],
    example: [1, 2],
    description: "IDs repetidos ou separados por vírgulas.",
  })
@Transform(({ value }) => parseStoreIds(value))
@IsArray()
@ArrayNotEmpty({ message: "Informe pelo menos uma loja." })
@IsInt({ each: true, message: "Informe códigos de loja inteiros." })
@Min(1, { each: true })
@Max(2147483647, { each: true })
storeIds: number[];
@ApiProperty({ format: "date", example: "2025-05-10" })
@Matches(/^\d{4}-\d{2}-\d{2}$/)
@IsDateString({ strict: true }, { message: "Data inicial inválida." })
initialDate: string;
@ApiProperty({ format: "date", example: "2025-05-16" })
@Matches(/^\d{4}-\d{2}-\d{2}$/)
@IsDateString({ strict: true }, { message: "Data final inválida." })
finalDate: string;
}
```

## GetProductTypesQueryDto

[Fonte](../../../apps/api/src/fiscal/top/dto/get-product-types.query.dto.ts)

```ts
class GetProductTypesQueryDto  {
@ApiPropertyOptional({
    description: "Texto para filtrar por id (numérico) ou descrição do tipo de produto",
    example: "2 ou alimento",
  })
@IsOptional()
@IsString()
q?: string;
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page?: number;
@ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
limit?: number;
}
```

## GetProductsQueryDto

[Fonte](../../../apps/api/src/fiscal/top/dto/get-products.query.dto.ts)

```ts
class GetProductsQueryDto  {
@ApiPropertyOptional({
    description: "Texto para filtrar por id (numérico) ou descrição do produto",
    example: "100 ou arroz",
  })
@IsOptional()
@IsString()
q?: string;
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page?: number;
@ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
limit?: number;
}
```

## GetStoresQueryDto

[Fonte](../../../apps/api/src/fiscal/top/dto/get-stores.query.dto.ts)

```ts
class GetStoresQueryDto  {
@ApiPropertyOptional({
    description: "Texto para filtrar por id (numérico) ou descrição",
    example: "12 ou matriz",
  })
@IsOptional()
@IsString()
q?: string;
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page?: number;
@ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
limit?: number;
}
```

## GetSuppliersQueryDto

[Fonte](../../../apps/api/src/fiscal/top/dto/get-suppliers.query.dto.ts)

```ts
class GetSuppliersQueryDto  {
@ApiPropertyOptional({
    description: "Texto para filtrar por id (numérico) ou razão social",
    example: "123 ou comercio",
  })
@IsOptional()
@IsString()
q?: string;
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page?: number;
@ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
limit?: number;
}
```

## GetUsersQueryDto

[Fonte](../../../apps/api/src/fiscal/top/dto/get-users.query.dto.ts)

```ts
class GetUsersQueryDto  {
@ApiPropertyOptional({
    description: "Texto para filtrar por id (numérico) ou nome do usuário",
    example: "15 ou joao",
  })
@IsOptional()
@IsString()
q?: string;
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page?: number;
@ApiPropertyOptional({ example: 20, default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
limit?: number;
}
```

## RestricaoTopQueryDto

[Fonte](../../../apps/api/src/fiscal/top/dto/restricao-top.query.dto.ts)

```ts
class RestricaoTopQueryDto  {
@ApiProperty({ type: Number, example: 1, description: 'Código da TOP' })
@IsNumber()
@Type(() => Number)
@IsNotEmpty()
codtipoper: number;
@ApiProperty({ type: Number, example: 1, description: 'Código do tipo movimento. 1=Nota Entrada; 2=Nota Saída; 3=Nota Despesa' })
@IsNumber()
@Type(() => Number)
@IsNotEmpty()
tipmov: number;
@ApiProperty({ type: Number, example: 1, description: 'Código do tipo restrição.' })
@IsNumber()
@Type(() => Number)
@IsNotEmpty()
tiporestricao: number;
}
```

## UpdateRestricaoTopDto

[Fonte](../../../apps/api/src/fiscal/top/dto/update-restricao-top.dto.ts)

```ts
class UpdateRestricaoTopDto  {
@ApiProperty({ example: 56 })
@Type(() => Number)
@IsNumber()
codtipoper: number;
@ApiProperty({ example: 1 })
@Type(() => Number)
@IsNumber()
id_tipmov: number;
@ApiProperty({ example: 6 })
@Type(() => Number)
@IsNumber()
id_tiporestricao: number;
@ApiProperty({
        example: [1, 2, 3],
        required: false,
        description: 'Lista de códigos de coluna da restrição',
    })
@IsOptional()
@IsArray()
@Type(() => Number)
codcolrest?: number[];
@ApiProperty({
        example: ['A', 'B'],
        required: false,
        description: 'Lista de séries (somente para tipo restrição = 4)',
    })
@IsOptional()
@IsArray()
@IsString({ each: true })
series?: string[];
@ApiProperty({
        enum: ['S', 'N'],
        example: 'S',
    })
@IsIn(['S', 'N'])
restricao: 'S' | 'N';
}
```

## CreateLauncherMenuSectionDto

[Fonte](../../../apps/api/src/launcher-menu/dto/launcher-menu-section.dto.ts)

```ts
class CreateLauncherMenuSectionDto  {
@ApiProperty({ maxLength: 160, description: "Nome da seção; espaços nas pontas são removidos pelo serviço." })
@IsString()
@IsNotEmpty()
@MaxLength(160)
label: string;
@ApiPropertyOptional({ type: String, nullable: true, maxLength: 100, description: "Chave estática ou de seção existente; ausente, null ou vazia cria na raiz." })
@IsOptional()
@IsString()
@MaxLength(100)
parentMenuKey?: string | null;
@ApiProperty({ enum: REPORT_LAUNCHER_ICON_KEYS })
@IsIn(REPORT_LAUNCHER_ICON_KEYS)
iconKey: (typeof REPORT_LAUNCHER_ICON_KEYS)[number];
@ApiProperty({ type: "integer", minimum: -10_000, maximum: 10_000 })
@IsInt()
@Min(-10_000)
@Max(10_000)
sortOrder: number;
}
```

## UpdateLauncherMenuSectionDto

[Fonte](../../../apps/api/src/launcher-menu/dto/launcher-menu-section.dto.ts)

```ts
class UpdateLauncherMenuSectionDto extends PartialType(
  CreateLauncherMenuSectionDto,
) {
@ApiPropertyOptional({ type: String, nullable: true, maxLength: 160, description: "Ausente ou null preserva o nome; texto só com espaços é recusado." })
label?: string;
@ApiPropertyOptional({ type: String, nullable: true, maxLength: 100, description: "Ausente preserva o pai; null ou vazia move para a raiz." })
parentMenuKey?: string | null;
@ApiPropertyOptional({ type: String, nullable: true, enum: [...REPORT_LAUNCHER_ICON_KEYS, null], description: "null passa pela validação parcial, mas a persistência atual retorna 500." })
iconKey?: (typeof REPORT_LAUNCHER_ICON_KEYS)[number];
@ApiPropertyOptional({ type: "integer", nullable: true, minimum: -10_000, maximum: 10_000, description: "null passa pela validação parcial, mas a persistência atual retorna 500." })
sortOrder?: number;
}
```

## ListMobileDeviceAuditEventsQueryDto

[Fonte](../../../apps/api/src/mobile-device/dto/list-mobile-device-audit-events.query.dto.ts)

```ts
class ListMobileDeviceAuditEventsQueryDto  {
@ApiProperty({ format: "uuid" })
@IsUUID()
deviceId: string;
@ApiProperty({ format: "date" })
@IsDateString()
initialDate: string;
@ApiProperty({ format: "date" })
@IsDateString()
finalDate: string;
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@MaxLength(120)
eventType?: string;
@ApiPropertyOptional({ default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
@ApiPropertyOptional({ enum: SORT_DIRECTIONS, default: "desc" })
@IsOptional()
@IsIn(SORT_DIRECTIONS)
sortDirection: SortDirection;
}
```

## ListMobileDevicesQueryDto

[Fonte](../../../apps/api/src/mobile-device/dto/list-mobile-devices.query.dto.ts)

```ts
class ListMobileDevicesQueryDto  {
@ApiPropertyOptional({ description: "Busca parcial pelo nome exibido do dispositivo." })
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@MaxLength(120)
name?: string;
@ApiPropertyOptional({
    description: "Installation ID completo do dispositivo.",
    format: "uuid",
  })
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsUUID()
identifier?: string;
@ApiPropertyOptional({ enum: MOBILE_DEVICE_STATUSES })
@IsOptional()
@IsIn(MOBILE_DEVICE_STATUSES)
status?: (typeof MOBILE_DEVICE_STATUSES)[number];
@ApiPropertyOptional({ type: Number, isArray: true })
@IsOptional()
@Transform(({ value }) => toIntArray(value))
storeIds?: number[];
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@MaxLength(40)
platform?: string;
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@MaxLength(40)
appVersion?: string;
@ApiPropertyOptional()
@IsOptional()
@Transform(({ value }) => trimOptional(value))
@IsString()
@MaxLength(40)
registrationSource?: string;
@ApiPropertyOptional({ format: "date" })
@IsOptional()
@IsDateString()
lastSeenFrom?: string;
@ApiPropertyOptional({ format: "date" })
@IsOptional()
@IsDateString()
lastSeenTo?: string;
@ApiPropertyOptional({ format: "date" })
@IsOptional()
@IsDateString()
lastSyncFrom?: string;
@ApiPropertyOptional({ format: "date" })
@IsOptional()
@IsDateString()
lastSyncTo?: string;
@ApiPropertyOptional({ default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ default: 20, maximum: 100 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
@ApiPropertyOptional({ enum: MOBILE_DEVICE_SORT_FIELDS, default: "lastSeenAt" })
@IsOptional()
@IsIn(MOBILE_DEVICE_SORT_FIELDS)
sortBy: MobileDeviceSortField;
@ApiPropertyOptional({ enum: SORT_DIRECTIONS, default: "desc" })
@IsOptional()
@IsIn(SORT_DIRECTIONS)
sortDirection: SortDirection;
}
```

## MobileBootstrapQueryDto

[Fonte](../../../apps/api/src/mobile-device/dto/mobile-bootstrap.query.dto.ts)

```ts
class MobileBootstrapQueryDto  {
@IsOptional()
@IsString()
@MaxLength(128)
@ApiPropertyOptional()
cursor?: string;
}
```

## MobileDeviceAdminActionDto

[Fonte](../../../apps/api/src/mobile-device/dto/mobile-device-admin-action.dto.ts)

```ts
class MobileDeviceAdminActionDto  {
@ApiProperty({
    minLength: 3,
    maxLength: 300,
    example: "Aparelho recolhido para manutenção.",
  })
@Transform(({ value }) => trimText(value))
@IsString()
@MinLength(3)
@MaxLength(300)
@Matches(REASON_CONTROL_CHARACTERS, {
    message: "reason não pode conter caracteres de controle.",
  })
reason: string;
@ApiPropertyOptional({ minimum: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(2_147_483_647)
expectedAuthorizationRevision?: number;
}
```

## RevokeMobileDeviceDto

[Fonte](../../../apps/api/src/mobile-device/dto/mobile-device-admin-action.dto.ts)

```ts
class RevokeMobileDeviceDto  {
@ApiPropertyOptional({
    minLength: 3,
    maxLength: 300,
    description:
      "Obrigatória na interface administrativa; opcional para compatibilidade com o consumidor legado.",
  })
@IsOptional()
@Transform(({ value }) => trimText(value))
@IsString()
@MinLength(3)
@MaxLength(300)
@Matches(REASON_CONTROL_CHARACTERS, {
    message: "reason não pode conter caracteres de controle.",
  })
reason?: string;
@ApiPropertyOptional({ minimum: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(2_147_483_647)
expectedAuthorizationRevision?: number;
}
```

## AuthorizeMobileDeviceDto

[Fonte](../../../apps/api/src/mobile-device/dto/mobile-device-admin-action.dto.ts)

```ts
class AuthorizeMobileDeviceDto extends MobileDeviceAdminActionDto {
@ApiProperty({ enum: ["REVOKED", "BLOCKED"] })
@IsIn(["REVOKED", "BLOCKED"])
expectedStatus: "REVOKED" | "BLOCKED";
}
```

## ProvisionMobileDeviceDto

[Fonte](../../../apps/api/src/mobile-device/dto/provision-mobile-device.dto.ts)

```ts
class ProvisionMobileDeviceDto  {
@IsUUID()
@ApiProperty()
installationId: string;
@IsString()
@MaxLength(120)
@ApiProperty()
deviceName: string;
@IsIn(["android", "ios"])
@ApiProperty({ enum: ["android", "ios"] })
platform: "android" | "ios";
@IsOptional()
@IsString()
@MaxLength(40)
@ApiPropertyOptional()
appVersion?: string;
@IsOptional()
@IsString()
@MaxLength(120)
@ApiPropertyOptional()
deviceModel?: string;
@IsArray()
@ArrayMinSize(1)
@Type(() => Number)
@IsInt({ each: true })
@Min(1, { each: true })
@ApiProperty({ type: Number, isArray: true })
storeIds: number[];
}
```

## RegisterMobileDeviceDto

[Fonte](../../../apps/api/src/mobile-device/dto/register-mobile-device.dto.ts)

```ts
class RegisterMobileDeviceDto  {
@IsUUID()
@ApiProperty()
installationId: string;
@IsString()
@MinLength(1)
@MaxLength(120)
@ApiProperty()
deviceName: string;
@IsIn(["android", "ios"])
@ApiProperty({ enum: ["android", "ios"] })
platform: "android" | "ios";
@IsOptional()
@IsString()
@MaxLength(40)
@ApiPropertyOptional()
appVersion?: string;
@IsOptional()
@IsString()
@MaxLength(120)
@ApiPropertyOptional()
deviceModel?: string;
@IsBase64()
@MaxLength(128)
@ApiProperty({ description: "Material secreto gerado e protegido pela instalacao." })
registrationKey: string;
@IsArray()
@ArrayMaxSize(100)
@Type(() => Number)
@IsInt({ each: true })
@Min(1, { each: true })
@ApiPropertyOptional({ type: Number, isArray: true, default: [] })
storeIds: number[];
}
```

## RotateMobileDeviceTokenDto

[Fonte](../../../apps/api/src/mobile-device/dto/rotate-mobile-device-token.dto.ts)

```ts
class RotateMobileDeviceTokenDto  {
@IsString()
@IsNotEmpty()
@MaxLength(512)
@ApiProperty()
deviceRefreshToken: string;
}
```

## UpdateMobileDeviceStoresDto

[Fonte](../../../apps/api/src/mobile-device/dto/update-mobile-device-stores.dto.ts)

```ts
class UpdateMobileDeviceStoresDto  {
@ApiProperty({ type: Number, isArray: true, example: [1, 5] })
@Transform(({ value }) => normalizeStoreIds(value))
@IsArray()
@ArrayMinSize(1)
@ArrayUnique()
@Type(() => Number)
@IsInt({ each: true })
@Min(1, { each: true })
@Max(2_147_483_647, { each: true })
storeIds: number[];
@ApiProperty({
    minLength: 3,
    maxLength: 300,
    example: "Aparelho transferido para a operação das lojas selecionadas.",
  })
@Transform(({ value }) => trimText(value))
@IsString()
@MinLength(3)
@MaxLength(300)
@Matches(/^[^\u0000-\u001F\u007F]+$/, {
    message: "reason não pode conter caracteres de controle.",
  })
reason: string;
@ApiPropertyOptional({ minimum: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(2_147_483_647)
expectedAuthorizationRevision?: number;
}
```

## UpdateOwnMobileDeviceDto

[Fonte](../../../apps/api/src/mobile-device/dto/update-own-mobile-device.dto.ts)

```ts
class UpdateOwnMobileDeviceDto  {
@Transform(({ value }) =>
    typeof value === "string" ? value.trim() : value,
  )
@IsString()
@MinLength(1)
@MaxLength(MOBILE_DEVICE_NAME_MAX_LENGTH)
@Matches(/^[^\u0000-\u001F\u007F-\u009F]*$/u, {
    message: "name não pode conter caracteres de controle.",
  })
@ApiProperty({
    maxLength: MOBILE_DEVICE_NAME_MAX_LENGTH,
    description: "Nome exibido para identificar esta instalação.",
  })
name: string;
}
```

## ListMobileSyncLogsQueryDto

[Fonte](../../../apps/api/src/mobile-sync/dto/list-mobile-sync-logs.query.dto.ts)

```ts
class ListMobileSyncLogsQueryDto  {
@ApiPropertyOptional({
    format: 'uuid',
    description:
      'Installation ID gravado em mobile_event_receipts.device_id.',
  })
@IsOptional()
@IsUUID()
deviceInstallationId?: string;
@ApiPropertyOptional({
    format: 'uuid',
    deprecated: true,
    description:
      'Alias legado de deviceInstallationId, mantido para compatibilidade.',
  })
@IsOptional()
@IsUUID()
deviceId?: string;
@ApiPropertyOptional({
    example: '2026-03-01',
    description: 'Data inicial do log (YYYY-MM-DD).',
  })
@IsOptional()
@IsDateString()
initialDate?: string;
@ApiPropertyOptional({
    example: '2026-03-24',
    description: 'Data final do log (YYYY-MM-DD).',
  })
@IsOptional()
@IsDateString()
finalDate?: string;
@ApiPropertyOptional({ example: 12, description: 'Usuario do sistema web.' })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
userId?: number;
@ApiPropertyOptional({
    enum: MOBILE_SYNC_LOG_ROUTINE_TYPES,
    description: 'Tipo da rotina mobile.',
  })
@IsOptional()
@IsIn(MOBILE_SYNC_LOG_ROUTINE_TYPES)
routineType?: MobileSyncLogRoutineType;
@ApiPropertyOptional({
    enum: MOBILE_SYNC_LOG_STATUSES,
    description: 'Status técnico da transmissão.',
  })
@IsOptional()
@IsIn(MOBILE_SYNC_LOG_STATUSES)
status?: (typeof MOBILE_SYNC_LOG_STATUSES)[number];
@ApiPropertyOptional({
    type: Number,
    isArray: true,
    example: [1, 5],
    description: 'Lojas filtradas. Aceita repeticao ou string separada por virgula.',
  })
@IsOptional()
@Transform(({ value }) => toIntArray(value))
storeIds?: number[];
@ApiPropertyOptional({ example: 1, default: 1 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
page: number;
@ApiPropertyOptional({ example: 20, default: 20 })
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
pageSize: number;
}
```

## PullMobileSyncCatalogDto

[Fonte](../../../apps/api/src/mobile-sync/dto/pull-mobile-sync-catalog.dto.ts)

```ts
class PullMobileSyncCatalogDto  {
@IsIn(MOBILE_CATALOG_DOMAINS)
@ApiProperty({ enum: [...MOBILE_CATALOG_DOMAINS] })
domain: typeof MOBILE_CATALOG_DOMAINS[number];
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ example: 1 })
storeId: number;
@IsOptional()
@Matches(/^[a-f0-9]{64}$/)
@ApiPropertyOptional({ type: String, nullable: true })
productRevision?: string | null;
}
```

## MobileSyncEventDto

[Fonte](../../../apps/api/src/mobile-sync/dto/push-mobile-sync-events.dto.ts)

```ts
class MobileSyncEventDto  {
@IsUUID()
@ApiProperty({ example: "6d35fc53-c87e-4766-b3f6-70d43f112f8c" })
eventId: string;
@IsString()
@IsNotEmpty()
@MaxLength(120)
@ApiProperty({ example: "mobile.noop" })
eventType: string;
@IsOptional()
@IsString()
@MaxLength(120)
@ApiProperty({ required: false, example: "inventory" })
aggregateType?: string;
@IsOptional()
@IsString()
@MaxLength(255)
@ApiProperty({ required: false, example: "inventory:store:1" })
aggregateKey?: string;
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ required: false, example: 1 })
storeId?: number;
@IsOptional()
@IsString()
@MaxLength(120)
@ApiProperty({ required: false, example: "device-android-01" })
deviceId?: string;
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
@ApiProperty({
    required: false,
    description: "Usuario que criou o evento offline.",
  })
actorUserId?: number;
@IsOptional()
@Type(() => Number)
@IsInt()
@Min(0)
@ApiProperty({ required: false })
authorizationRevision?: number;
@Type(() => Number)
@IsInt()
@Min(1)
@ApiProperty({ example: 1 })
schemaVersion: number;
@IsObject()
@ApiProperty({
    type: "object",
    additionalProperties: true,
    example: { message: "hello" },
  })
payload: Record<string, unknown>;
}
```

## PushMobileSyncEventsDto

[Fonte](../../../apps/api/src/mobile-sync/dto/push-mobile-sync-events.dto.ts)

```ts
class PushMobileSyncEventsDto  {
@IsArray()
@ArrayMinSize(1)
@ArrayMaxSize(25)
@ArrayUnique((event: MobileSyncEventDto) => event?.eventId)
@ValidateNested({ each: true })
@Type(() => MobileSyncEventDto)
@ApiProperty({ type: MobileSyncEventDto, isArray: true, maxItems: 25 })
events: MobileSyncEventDto[];
}
```

## CreateMobileReleaseDto

[Fonte](../../../apps/api/src/mobile-updates/dto/create-mobile-release.dto.ts)

```ts
class CreateMobileReleaseDto  {
@IsString()
@IsNotEmpty()
@MaxLength(32)
@Matches(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/)
versionName: string;
@Transform(({ value }) => toNumber(value))
@IsInt()
@Min(1)
buildNumber: number;
@IsOptional()
@IsString()
changelog?: string;
@Transform(({ value }) => toBoolean(value))
@IsOptional()
@IsBoolean()
required?: boolean;
@Transform(({ value }) => toBoolean(value))
@IsOptional()
@IsBoolean()
publishNow?: boolean;
}
```

## UpdateMobileReleaseDto

[Fonte](../../../apps/api/src/mobile-updates/dto/update-mobile-release.dto.ts)

```ts
class UpdateMobileReleaseDto  {
@ApiPropertyOptional({ type: String, nullable: true })
@IsOptional()
@IsString()
changelog?: string;
@ApiPropertyOptional({ type: Boolean, nullable: true })
@Transform(({ value }) => toBoolean(value))
@IsOptional()
@IsBoolean()
isPublished?: boolean;
@ApiPropertyOptional({ type: Boolean, nullable: true })
@Transform(({ value }) => toBoolean(value))
@IsOptional()
@IsBoolean()
isLatest?: boolean;
@ApiPropertyOptional({ type: Boolean, nullable: true })
@Transform(({ value }) => toBoolean(value))
@IsOptional()
@IsBoolean()
isRequired?: boolean;
}
```

## CreateNotificationDto

[Fonte](../../../apps/api/src/notifications/dto/create-notification.dto.ts)

```ts
class CreateNotificationDto  {
@ApiProperty()
@IsString()
type: string;
@ApiProperty()
@IsString()
title: string;
@ApiProperty()
@IsString()
message: string;
@ApiProperty({ ...notificationDataSchema, required: false })
@IsOptional()
data?: Record<string, any>;
@ApiProperty({ type: 'array', items: { type: 'integer' }, description: 'IDs dos destinatários; array vazio é aceito e duplicados chegam à restrição única do banco.' })
@IsArray()
@IsInt({ each: true })
userIds: number[];
}
```

## MarkNotificationReadDto

[Fonte](../../../apps/api/src/notifications/dto/mark-notification-read.dto.ts)

```ts
class MarkNotificationReadDto  {
@ApiProperty()
@IsBoolean()
read: boolean;
}
```

## CreateReportDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class CreateReportDto  {
@IsString()
@Matches(/^[a-z][a-z0-9-]{2,79}$/)
key: string;
@IsString()
@IsNotEmpty()
@MaxLength(160)
name: string;
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string;
@IsEnum(DataDictionarySource)
dataSource: DataDictionarySource;
@IsOptional()
@IsBoolean()
controlAccess?: boolean;
}
```

## UpdateReportDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class UpdateReportDto  {
@IsOptional()
@IsString()
@IsNotEmpty()
@MaxLength(160)
name?: string;
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string | null;
@IsOptional()
@IsBoolean()
active?: boolean;
@IsOptional()
@IsBoolean()
controlAccess?: boolean;
}
```

## SaveDraftDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class SaveDraftDto  {
@IsOptional()
@IsUUID()
versionId?: string;
@IsInt()
@Min(1)
revision: number;
@IsString()
sqlText: string;
@IsObject()
pageConfig: Record<string, unknown>;
@IsObject()
layout: Record<string, unknown>;
@IsArray()
parameters: unknown[];
@IsArray()
fields: unknown[];
@IsArray()
variables: unknown[];
@IsArray()
groups: unknown[];
}
```

## PublishReportDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class PublishReportDto  {
@IsOptional()
@IsUUID()
versionId?: string;
@IsOptional()
@IsInt()
@Min(1)
revision?: number;
}
```

## QueryParameterDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class QueryParameterDto  {
@IsString()
@Matches(/^[A-Za-z_][A-Za-z0-9_]*$/)
name: string;
@IsString()
type: string;
@IsOptional()
required?: boolean;
@IsOptional()
defaultValue?: unknown;
@IsOptional()
sampleValue?: unknown;
}
```

## ReportQueryDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class ReportQueryDto  {
@IsString()
sqlText: string;
@IsArray()
@ValidateNested({ each: true })
@Type(() => QueryParameterDto)
parameters: QueryParameterDto[];
@IsOptional()
@IsInt()
@Min(0)
@Max(50_000)
limit?: number;
}
```

## ExecuteReportDto

[Fonte](../../../apps/api/src/report-builder/dto/report-builder.dto.ts)

```ts
class ExecuteReportDto  {
@IsOptional()
@IsObject()
parameters?: Record<string, unknown>;
}
```

## CreateReportLauncherDto

[Fonte](../../../apps/api/src/report-builder/dto/report-launcher.dto.ts)

```ts
class CreateReportLauncherDto  {
@IsString()
@MaxLength(160)
label: string;
@IsOptional()
@IsString()
@MaxLength(2000)
description?: string | null;
@IsString()
@MaxLength(100)
parentMenuKey: string;
@IsOptional()
@IsIn(REPORT_LAUNCHER_ICON_KEYS)
iconKey?: (typeof REPORT_LAUNCHER_ICON_KEYS)[number] | null;
@IsOptional()
@IsInt()
@Min(-10_000)
@Max(10_000)
sortOrder?: number;
@IsOptional()
@IsBoolean()
enabled?: boolean;
@IsOptional()
@IsObject()
parameterPreset?: Record<string, unknown> | null;
@IsOptional()
@IsArray()
@ArrayMaxSize(20)
@ArrayUnique()
@IsString({ each: true })
@MaxLength(80, { each: true })
keywords?: string[];
}
```

## UpdateReportLauncherDto

[Fonte](../../../apps/api/src/report-builder/dto/report-launcher.dto.ts)

```ts
class UpdateReportLauncherDto extends PartialType(
  CreateReportLauncherDto,
) {

}
```

## ExecuteQueryDto

[Fonte](../../../apps/api/src/snk-api/dto/execute-query.dto.ts)

```ts
class ExecuteQueryDto  {
@ApiProperty({ minLength: 5, example: 'SELECT 1 AS SYNTHETIC_VALUE',
    description: 'Texto encaminhado ao provedor. A validação atual exige string com pelo menos cinco caracteres.' })
@IsString()
@MinLength(5)
sql: string;
}
```

## StorageListDto

[Fonte](../../../apps/api/src/storage/storage-files.dto.ts)

```ts
class StorageListDto  {
@IsIn(FILE_AREAS)
@IsOptional()
area: string;
@IsString()
@MaxLength(1024)
@IsOptional()
path: inferred;
@IsString()
@MaxLength(160)
@IsOptional()
q: inferred;
@Type(() => Number)
@IsInt()
@Min(1)
@IsOptional()
page: inferred;
@Type(() => Number)
@IsInt()
@Min(1)
@Max(100)
@IsOptional()
pageSize: inferred;
}
```

## StorageContentDto

[Fonte](../../../apps/api/src/storage/storage-files.dto.ts)

```ts
class StorageContentDto  {
@IsIn(FILE_AREAS)
area: string;
@IsString()
@MaxLength(1024)
key: string;
}
```

## ManagedFileKeyDto

[Fonte](../../../apps/api/src/storage/storage-files.dto.ts)

```ts
class ManagedFileKeyDto  {
@IsString()
@MaxLength(255)
key: string;
}
```

## RenameManagedFileDto

[Fonte](../../../apps/api/src/storage/storage-files.dto.ts)

```ts
class RenameManagedFileDto extends ManagedFileKeyDto {
@IsString()
@MaxLength(160)
name: string;
}
```
