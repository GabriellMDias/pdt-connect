# Banco: okr

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.OkrBuyerResponsibility](#publicokrbuyerresponsibility)
- [public.OkrBuyerTarget](#publicokrbuyertarget)

## public.OkrBuyerResponsibility

Responsabilidade de um comprador por mercadológico de primeiro nível, sem duplicar o par.

Responsável: **API de Compras** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/okr.json).

Mantido pela configuração de metas e responsabilidades de compras. Alterações futuras devem preservar a referência temporal das metas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | text | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| userId | integer | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| mercadologico1 | integer | não | — | — | INTERNAL | Código do primeiro nível mercadológico no VRMaster. | Não aceita NULL. |

### Chaves, restrições e índices de OkrBuyerResponsibility

- **OkrBuyerResponsibility_mercadologico1_idx**: `CREATE INDEX "OkrBuyerResponsibility_mercadologico1_idx" ON public."OkrBuyerResponsibility" USING btree (mercadologico1)`
- **OkrBuyerResponsibility_pkey**: `CREATE UNIQUE INDEX "OkrBuyerResponsibility_pkey" ON public."OkrBuyerResponsibility" USING btree (id)`
- **OkrBuyerResponsibility_pkey**: `PRIMARY KEY (id)`
- **OkrBuyerResponsibility_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **OkrBuyerResponsibility_userId_mercadologico1_key**: `CREATE UNIQUE INDEX "OkrBuyerResponsibility_userId_mercadologico1_key" ON public."OkrBuyerResponsibility" USING btree ("userId", mercadologico1)`

## public.OkrBuyerTarget

Meta de margem sobre venda por mercadológico de primeiro nível, período semanal/mensal e referência.

Responsável: **API de Compras** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/okr.json).

Mantido pela configuração de metas e responsabilidades de compras. Alterações futuras devem preservar a referência temporal das metas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | text | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| mercadologico1 | integer | não | — | — | INTERNAL | Código do primeiro nível mercadológico no VRMaster. | Não aceita NULL. |
| periodType | "OkrTargetPeriod" | não | — | — | INTERNAL | Periodicidade semanal ou mensal da meta. | Não aceita NULL. |
| referenceDate | date | não | — | — | INTERNAL | Data de referência da meta no período escolhido. | Não aceita NULL. |
| marginOnSale | numeric(7,4) | não | — | — | INTERNAL | Meta de margem sobre venda em percentual de 0 a 100 (por exemplo, 25 representa 25%); não é markup sobre custo. | Não aceita NULL. |
| createdByUserId | integer | não | — | — | INTERNAL | Usuário que criou a configuração, versão ou artefato. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de OkrBuyerTarget

- **OkrBuyerTarget_createdByUserId_fkey**: `FOREIGN KEY ("createdByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **OkrBuyerTarget_mercadologico1_periodType_referenceDate_key**: `CREATE UNIQUE INDEX "OkrBuyerTarget_mercadologico1_periodType_referenceDate_key" ON public."OkrBuyerTarget" USING btree (mercadologico1, "periodType", "referenceDate")`
- **OkrBuyerTarget_periodType_referenceDate_idx**: `CREATE INDEX "OkrBuyerTarget_periodType_referenceDate_idx" ON public."OkrBuyerTarget" USING btree ("periodType", "referenceDate")`
- **OkrBuyerTarget_pkey**: `CREATE UNIQUE INDEX "OkrBuyerTarget_pkey" ON public."OkrBuyerTarget" USING btree (id)`
- **OkrBuyerTarget_pkey**: `PRIMARY KEY (id)`
