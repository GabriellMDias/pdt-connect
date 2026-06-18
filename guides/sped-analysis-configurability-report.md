# Relatório de Parametrização das Análises SPED

## 1. Objetivo

Este relatório mapeia a implementação atual das análises do SPED Fiscal no PDT Connect e avalia quais partes podem, no futuro, ser administradas por configuração sem alteração de código.

O escopo desta análise é exclusivamente documental. Nenhuma regra fiscal, parser, migration, modelo Prisma ou comportamento de execução foi alterado durante a elaboração deste relatório.

### 1.1 Resumo executivo

- O fluxo executa **27 análises registradas** em `AnalisesDisponiveis`.
- Existe **1 análise completa não registrada** (`BaseICMSC100xC190`) e **1 função legada não referenciada** (`validarPisC100xC170`).
- As 27 análises executadas dividem-se em:
  - 11 reconciliações agregadas entre C100 e C170/C190;
  - 15 validações item a item com raiz em C170;
  - 1 relatório de cruzamento C170 + 0200 + 0400, sem conceito de erro.
- As 11 regras item a item que usam apenas campos do C170 são as melhores candidatas para uma primeira parametrização.
- Quatro regras de tipo de item dependem de lookup no 0200 e exigem adaptação moderada.
- As reconciliações agregadas já compartilham duas factories, o que demonstra um padrão configurável, mas precisam de um executor próprio para agregação, arredondamento e tolerância.
- Validação estrutural, parsing, associação de registros e identificação de loja devem continuar fixos no código.
- O banco auxiliar já possui `AnalysisType`, `AnalysisField` e `AnalysisResult`, mas eles armazenam identidade, apresentação e resultado. Eles **não representam condições, exceções, versão da regra ou auditoria**.
- `AnalysisType.active` é consultável pela API, mas não é usado por `SpedService` para decidir quais análises executar.

## 2. Fluxo atual da análise SPED

```mermaid
flowchart TD
    A["React: /relatorio_sped/upload"] -->|"POST multipart file"| B["AnalysisController.uploadSped"]
    B --> C["Multer + SpedStorageService"]
    C --> D["SpedService.processarArquivo"]
    D --> E["Leitura linha a linha"]
    E --> F["Parsers 0000, 0200, 0400, C100, C170 e C190"]
    F --> G["Contexto em memória: notas, itens0200 e R0400"]
    G --> H["AnalisesDisponiveis, em ordem fixa"]
    H --> I["AnalysisType + AnalysisField"]
    H --> J["AnalysisResult.data: fields, errors e summary"]
    J --> K["GET /analysis/sped/by-file/:id"]
    K --> L["React: /relatorio_sped/analises/:id"]
```

### 2.1 Upload e armazenamento

1. `RelatorioSPEDUpload.tsx` envia o arquivo no campo multipart `file` para `POST /api/analysis/sped/upload`.
2. `AnalysisController.uploadSped` usa `FileInterceptor` com as opções de `sped-storage.service.ts`.
3. O storage valida extensão `.txt`, limita o arquivo a 100 MB, gera nome interno UUID e calcula SHA-256.
4. `SpedService.processarArquivo` cria `ArquivoAnalise` com status `Carregando` antes de iniciar o parse.

### 2.2 Parsing e contexto em memória

O arquivo é lido com `readline`, sem carregar todo o conteúdo em memória. Apenas seis tipos de registro são materializados:

| Registro | Destino | Chave/relacionamento atual |
|---|---|---|
| 0000 | Variáveis `cnpjLoja` e `dtFin` | Um cabeçalho esperado por arquivo |
| 0200 | `Map<string, Registro0200>` | `COD_ITEM` |
| 0400 | `Map<string, Registro0400>` | `COD_NAT` |
| C100 | `Map` de notas | `CHV_NFE` |
| C170 | Array `itens` da nota corrente | Associação posicional ao último C100 aceito |
| C190 | Array `resumosC190` da nota corrente | Associação posicional ao último C100 aceito |

O C100 só é aceito quando `COD_MOD` está em `01`, `1B`, `04`, `55` ou `65`. Registros não mapeados pelo parser não ficam disponíveis às análises.

### 2.3 Execução das análises

`AnalisesDisponiveis` é um array estático. `SpedService` percorre esse array sequencialmente e, para cada entrada:

1. cria ou localiza um `AnalysisType` pelo `code`;
2. sincroniza `AnalysisField` a partir do array `fields` definido em código;
3. chama `execute(notas, itens0200, R0400)`;
4. persiste um `AnalysisResult` com o payload:

```ts
{
  fields: FieldDefinition[],
  errors: unknown[],
  summary: {
    totalNotas: number,
    notasComErro: number
  }
}
```

Não há interface TypeScript única para o contrato de análise. O contrato acima é inferido pelas implementações e pelo consumidor.

### 2.4 Persistência e exibição

- `AnalysisType`: identidade (`code`), descrição, grupo e flag `active`.
- `AnalysisField`: metadados das colunas de resultado.
- `AnalysisResult`: resultado JSON por análise e arquivo.
- `ArquivoAnalise`: metadados do arquivo, usuário, loja, referência e status.
- `RelatorioSPEDAnalises.tsx`: agrupa resultados por `groupName`, usa `summary` no quadro geral e monta as colunas do modal a partir de `data.fields`.
- O array `data.errors` é usado tanto para erros quanto para linhas de relatório. `TipoItemxNat`, por exemplo, grava todas as linhas nesse campo, mas força `notasComErro` para zero por pertencer ao grupo `Relatórios SPED`.

### 2.5 Observações estruturais relevantes

Estas observações não alteram o comportamento atual, mas influenciam o desenho futuro:

1. **Ativação não controla execução:** `AnalysisType.active` é filtrado em `AnalysisService.findTypes`, porém `SpedService` sempre executa todo o array `AnalisesDisponiveis`.
2. **Ordem somente em código:** não existe ordem de execução persistida; vale a posição no array.
3. **Identidade parcialmente sincronizada:** `getOrCreateAnalysisType` usa `update: {}`. Alterações de descrição ou grupo no código não atualizam registros já existentes.
4. **Versão ausente:** `AnalysisResult` não registra qual versão da regra produziu o resultado. O campo `checksum` existe, mas não é preenchido neste fluxo.
5. **Falha de persistência silenciosa:** a criação de cada `AnalysisResult` está em um `try/catch` vazio. Uma falha de gravação pode não interromper o upload nem aparecer ao usuário.
6. **Metadados temporais:** os resultados são criados antes da atualização final de `ArquivoAnalise`. Nesse momento, `storeId` e `mesRef` ainda podem conter os valores provisórios usados na criação do arquivo.
7. **Métrica ambígua:** `notasComErro` recebe `erros.length`, que é quantidade de linhas apontadas, não quantidade distinta de notas.
8. **Falha de uma regra interrompe o conjunto:** não há isolamento por regra durante `analise.execute`. Uma exceção impede as análises seguintes.
9. **Sem exceções configuráveis:** listas permitidas e exceções estão embutidas nos `if`s.
10. **Sem escopo explícito:** as regras não usam um atributo configurado de entrada/saída; o escopo é inferido principalmente pelos CFOPs.

## 3. Arquivos e funções analisados

| Área | Arquivo/função | Responsabilidade |
|---|---|---|
| Rotas | `apps/api/src/analysis/analysis.controller.ts` | Upload, listagem de arquivos e consulta dos resultados por arquivo |
| Orquestração | `apps/api/src/analysis/sped.service.ts` | Parse, montagem do contexto, execução e persistência |
| Storage | `apps/api/src/analysis/sped-storage.service.ts` | Validação física e metadados do arquivo |
| Catálogo | `apps/api/src/analysis/analisesSped/analises-disponiveis.ts` | Lista e ordem das 27 análises executadas |
| Factory agregada | `apps/api/src/analysis/utils/createC100C170Comparison.ts` | Soma C170 e compara com C100 |
| Factory agregada | `apps/api/src/analysis/utils/createC100C190Comparison.ts` | Soma C190 e compara com C100 |
| Identidade | `apps/api/src/analysis/utils/getOrCreateAnalysisType.ts` | Upsert de `AnalysisType` pelo código |
| Colunas | `apps/api/src/analysis/utils/ensureAnalysisFields.ts` | Upsert de `AnalysisField` |
| Parsers | `apps/api/src/analysis/parsers/*.ts` | Conversão das linhas 0000, 0200, 0400, C100, C170 e C190 |
| Tipos | `apps/api/src/analysis/parsers/types.ts` | Campos disponíveis às regras atuais |
| Regras agregadas | `apps/api/src/analysis/analisesSped/c100/*.ts` | Configurações das factories C100↔C170/C190 |
| Regras item a item | `apps/api/src/analysis/analisesSped/c170/*.ts` | Validações de CFOP, CST, ICMS e tipo de item |
| Relatório | `apps/api/src/analysis/analisesSped/reports/tipoItemxNat.ts` | Cruzamento item, cadastro 0200 e natureza 0400 |
| Legado | `apps/api/src/analysis/validations/validar-pis-c100-c170.ts` | Implementação antiga não referenciada da reconciliação de PIS |
| Banco auxiliar | `apps/api/prisma/schema.prisma` | `AnalysisType`, `AnalysisField`, `AnalysisResult` e `ArquivoAnalise` |
| Upload web | `apps/web/src/pages/fiscal/obrigacoes/RelatorioSPEDUpload.tsx` | Seleção, envio e listagem de arquivos |
| Resultado web | `apps/web/src/pages/fiscal/obrigacoes/RelatorioSPEDAnalises.tsx` | Quadro-resumo, tabela dinâmica e exportação |

## 4. Inventário das análises existentes

### 4.1 Catálogo consolidado

Legenda de classificação:

- **Fácil:** predicado direto e lista/limite simples no mesmo registro.
- **Moderada:** exige join, agregação ou executor especializado, mas segue padrão repetível.
- **Fixa:** deve permanecer no parser/orquestrador.

| # | Análise | Status | Arquivo/função | Registros usados | Regra atual | Parametrizável? | Observações |
|---:|---|---|---|---|---|---|---|
| 1 | Valor do documento C100 x operação C190 | Executada | `c100xc190-valorDoc.ts` | C100, C190 | `abs(C100.VL_DOC - sum(C190.VL_OPR))`, arredondado em 2 casas, erro se ≥ 0,01 | Moderada | `code` é `BaseICMSC100xC190`, duplicado com a regra não registrada; descrição contém “doxumento” |
| 2 | ICMS C100 x C190 | Executada | `c100xc190-icms.ts` | C100, C190 | `abs(C100.VL_ICMS - sum(C190.VL_ICMS)) >= 0,01` | Moderada | Ignora nota sem C190 |
| 3 | Base ICMS C100 x C190 | **Não registrada** | `c100xc190-baseIcms.ts` | C100, C190 | `abs(C100.VL_BC_ICMS - sum(C190.VL_BC_ICMS)) >= 0,01` | Moderada | Não está em `AnalisesDisponiveis`; colide no `code` com a análise #1 |
| 4 | Base ICMS C100 x C170 | Executada | `c100xc170-baseIcms.ts` | C100, C170 | Compara `VL_BC_ICMS` com soma dos itens | Moderada | Ignora nota sem C170 |
| 5 | ICMS C100 x C170 | Executada | `c100xc170-icms.ts` | C100, C170 | Compara `VL_ICMS` com soma dos itens | Moderada | Tolerância fixa de 0,01 |
| 6 | Valor de mercadoria C100 x C170 | Executada | `c100xc170-valorMerc.ts` | C100, C170 | Compara `C100.VL_MERC` com soma de `C170.VL_ITEM` | Moderada | Campos de origem têm nomes diferentes |
| 7 | Base ICMS ST C100 x C170 | Executada | `c100xc170-baseIcmsSt.ts` | C100, C170 | Compara `VL_BC_ICMS_ST` com soma dos itens | Moderada | Sem filtros por CST/CFOP |
| 8 | Desconto C100 x C170 | Executada | `c100xc170-desc.ts` | C100, C170 | Compara `VL_DESC` com soma dos itens | Moderada | Sem exceções explícitas |
| 9 | ICMS ST C100 x C170 | Executada | `c100xc170-icmsSt.ts` | C100, C170 | Compara `VL_ICMS_ST` com soma dos itens | Moderada | Sem exceções explícitas |
| 10 | IPI C100 x C170 | Executada | `c100xc170-ipi.ts` | C100, C170 | Compara `VL_IPI` com soma dos itens | Moderada | Sem exceções explícitas |
| 11 | PIS C100 x C170 | Executada | `c100xc170-pis.ts` | C100, C170 | Compara `VL_PIS` com soma dos itens | Moderada | Há implementação legada equivalente fora do catálogo |
| 12 | COFINS C100 x C170 | Executada | `c100xc170-cofins.ts` | C100, C170 | Compara `VL_COFINS` com soma dos itens | Moderada | Sem exceções explícitas |
| 13 | CFOP 1.406 exige CST 060 | Executada | `cfop1406-CSTx60.ts` | C100, C170, 0200 para descrição | CFOP `1406` e CST diferente de `060` | Fácil | “x60” no nome, mas o código usa igualdade exata com `060` |
| 14 | CFOP 1.407 exige CST 060 | Executada | `cfop1407-CSTx60.ts` | C100, C170, 0200 para descrição | CFOP `1407` e CST diferente de `060` | Fácil | Mesmo padrão da #13 |
| 15 | CFOP 1.551 sem crédito ICMS | Executada | `cfop1551-comCredIcms.ts` | C100, C170, 0200 para descrição | CFOP `1551` e `VL_ICMS > 0` | Fácil | Descrição diz “com Crédito”, mas a mensagem afirma que não deve ter crédito |
| 16 | CFOP 1.551 exige CST 090 | Executada | `cfop1551-CSTx90.ts` | C100, C170, 0200 para descrição | CFOP `1551` e CST diferente de `090` | Fácil | Descrição chama 1.551 de “Uso e Consumo”; outras regras tratam como ativo imobilizado |
| 17 | CFOP 1.551 exige tipo de item 08 | Executada | `cfop1551-tipoItem8.ts` | C100, C170, 0200 | CFOP `1551` e `0200.TIPO_ITEM != 08` | Moderada | Lookup 0200 é parte da condição |
| 18 | CFOP 1.556 sem crédito ICMS | Executada | `cfop1556-comCredIcms.ts` | C100, C170, 0200 para descrição | CFOP `1556` e `VL_ICMS > 0` | Fácil | `valorICMS` é declarado como `int`, embora seja valor monetário |
| 19 | CFOP 1.556 exige CST 090 | Executada | `cfop1556-CSTx90.ts` | C100, C170, 0200 para descrição | CFOP `1556` e CST diferente de `090` | Fácil | Comparação exata com `090` |
| 20 | CFOP 1.556 exige tipo de item 07 | Executada | `cfop1556-tipoItem7.ts` | C100, C170, 0200 | CFOP `1556` e `0200.TIPO_ITEM != 07` | Moderada | Lookup 0200 é obrigatório e não usa optional chaining |
| 21 | Bonificação com crédito: CST 000/020 | Executada | `cfopBonif-comCredIcms-CST0220.ts` | C100, C170, 0200 para descrição | CFOP em `1910/2910`, `VL_ICMS > 0` e CST fora de `000/020` | Fácil | Resultado grava `cstIcms`, mas `fields` declara `cstICMS` |
| 22 | Bonificação sem crédito: CST 090/060 | Executada | `cfopBonif-semCredIcms-CST9060.ts` | C100, C170, 0200 para descrição | CFOP em `1910/2910`, `VL_ICMS === 0` e CST fora de `090/060` | Fácil | Mesma divergência `cstIcms` x `cstICMS` |
| 23 | Matéria-prima: CFOP x tipo 01/02 | Executada | `cfopMP-tipoItem0102.ts` | C100, C170, 0200 | CFOP em `1101/1401/2101/2401` e tipo fora de `01/02` | Moderada | Condição depende do 0200 |
| 24 | Matéria-prima/revenda: CFOP x CST | Executada | `cfopMPRev-CSTx02090.ts` | C100, C170, 0200 para descrição | CFOP em `1101/2101/1102/2102` e CST fora de `000/020/040/090` | Fácil | Nome usa “x00/x20/x40/x90”, implementação usa valores exatos |
| 25 | Matéria-prima ST exige CST 060 | Executada | `cfopMPSubTrib-CSTx60.ts` | C100, C170, 0200 para descrição | CFOP em `1401/2401` e CST diferente de `060` | Fácil | Lista simples de CFOPs |
| 26 | Revenda ST exige CST 060 | Executada | `cfopRevSubTrib-CSTx60.ts` | C100, C170, 0200 para descrição | CFOP em `1403/2403` e CST diferente de `060` | Fácil | `descrItem` e `cfop` têm a mesma ordem `3` em `fields` |
| 27 | Tipo 07 exige CFOP 1407/1556 | Executada | `tipoItem7xcfop1407&1556.ts` | C100, C170, 0200 | `TIPO_ITEM = 07` e CFOP fora de `1407/1556` | Moderada | É a regra inversa das validações por CFOP; trata 0200 ausente com fallback |
| 28 | Tipo Item x Natureza | Executada, relatório | `reports/tipoItemxNat.ts` | C100, C170, 0200, 0400 | Emite uma linha para cada C170, enriquecida com 0200 e 0400 | Moderada | Não é validação; usa `errors` como contêiner de linhas e `notasComErro = 0` |
| 29 | PIS C100 x C170 legado | **Não referenciada** | `validations/validar-pis-c100-c170.ts` | C100, C170 | Mesma reconciliação da análise #11 | Moderada | Deve ser tratada como legado/supersedida, não como regra adicional |

### 4.2 Detalhamento das reconciliações agregadas

As factories `createC100C170Comparison` e `createC100C190Comparison` implementam o mesmo algoritmo:

1. iterar cada nota C100;
2. ignorar a nota se não houver registros filhos do tipo esperado;
3. somar um campo numérico dos filhos;
4. comparar com um campo do C100;
5. aplicar diferença absoluta;
6. arredondar para duas casas;
7. apontar quando a diferença arredondada for maior ou igual a `0.01`.

| Análise | Campo C100 | Agregado | Campos retornados | Mensagem por linha | Cruzamento/agregação |
|---|---|---|---|---|---|
| Base ICMS C100 x C170 | `VL_BC_ICMS` | `SUM(C170.VL_BC_ICMS)` | chave, documento, participante, valor C100, soma C170, diferença | Não há; a descrição identifica a análise | C100→C170, soma |
| ICMS C100 x C170 | `VL_ICMS` | `SUM(C170.VL_ICMS)` | Mesmo padrão | Não há | C100→C170, soma |
| Valor mercadoria C100 x C170 | `VL_MERC` | `SUM(C170.VL_ITEM)` | Mesmo padrão | Não há | C100→C170, soma |
| Base ICMS ST C100 x C170 | `VL_BC_ICMS_ST` | `SUM(C170.VL_BC_ICMS_ST)` | Mesmo padrão | Não há | C100→C170, soma |
| Desconto C100 x C170 | `VL_DESC` | `SUM(C170.VL_DESC)` | Mesmo padrão | Não há | C100→C170, soma |
| ICMS ST C100 x C170 | `VL_ICMS_ST` | `SUM(C170.VL_ICMS_ST)` | Mesmo padrão | Não há | C100→C170, soma |
| IPI C100 x C170 | `VL_IPI` | `SUM(C170.VL_IPI)` | Mesmo padrão | Não há | C100→C170, soma |
| PIS C100 x C170 | `VL_PIS` | `SUM(C170.VL_PIS)` | Mesmo padrão | Não há | C100→C170, soma |
| COFINS C100 x C170 | `VL_COFINS` | `SUM(C170.VL_COFINS)` | Mesmo padrão | Não há | C100→C170, soma |
| Valor documento C100 x C190 | `VL_DOC` | `SUM(C190.VL_OPR)` | chave, documento, participante, valor C100, soma C190, diferença | Não há | C100→C190, soma |
| ICMS C100 x C190 | `VL_ICMS` | `SUM(C190.VL_ICMS)` | Mesmo padrão | Não há | C100→C190, soma |
| Base ICMS C100 x C190 | `VL_BC_ICMS` | `SUM(C190.VL_BC_ICMS)` | Mesmo padrão | Não há | C100→C190, soma; não executada |

**Exceções atuais:** apenas “não executar a comparação se não houver filho”. Não existem filtros por situação do documento, CFOP, CST, operação, tolerância específica por imposto ou exceção por loja/produto.

### 4.3 Detalhamento das validações item a item

| Análise | Campos usados na condição | Filtro/erro | Exceções atuais | Resultado e mensagem |
|---|---|---|---|---|
| CFOP 1406 x CST | `C170.CFOP`, `C170.CST_ICMS` | `CFOP = 1406 AND CST != 060` | Nenhuma | Dados da nota/item + `CFOP 1406 exige CST = 060...` |
| CFOP 1407 x CST | `C170.CFOP`, `C170.CST_ICMS` | `CFOP = 1407 AND CST != 060` | Nenhuma | Mesmo formato |
| CFOP 1551 x crédito | `C170.CFOP`, `C170.VL_ICMS` | `CFOP = 1551 AND VL_ICMS > 0` | Nenhuma | Inclui valor ICMS e mensagem fixa |
| CFOP 1551 x CST | `C170.CFOP`, `C170.CST_ICMS` | `CFOP = 1551 AND CST != 090` | Nenhuma | Dados da nota/item + mensagem |
| CFOP 1551 x tipo | `C170.CFOP`, `C170.COD_ITEM`, `0200.TIPO_ITEM` | `CFOP = 1551 AND TIPO_ITEM != 08` | Nenhuma | Inclui tipo encontrado |
| CFOP 1556 x crédito | `C170.CFOP`, `C170.VL_ICMS` | `CFOP = 1556 AND VL_ICMS > 0` | Nenhuma | Inclui valor ICMS e mensagem fixa |
| CFOP 1556 x CST | `C170.CFOP`, `C170.CST_ICMS` | `CFOP = 1556 AND CST != 090` | Nenhuma | Dados da nota/item + mensagem |
| CFOP 1556 x tipo | `C170.CFOP`, `C170.COD_ITEM`, `0200.TIPO_ITEM` | `CFOP = 1556 AND TIPO_ITEM != 07` | Nenhuma | Inclui tipo encontrado |
| Bonificação com crédito | `C170.CFOP`, `VL_ICMS`, `CST_ICMS` | `CFOP IN (1910,2910) AND VL_ICMS > 0 AND CST NOT IN (000,020)` | O estado “sem crédito” fica fora desta regra | Dados da nota/item + mensagem fixa |
| Bonificação sem crédito | `C170.CFOP`, `VL_ICMS`, `CST_ICMS` | `CFOP IN (1910,2910) AND VL_ICMS = 0 AND CST NOT IN (090,060)` | O estado “com crédito” fica fora desta regra | Dados da nota/item + mensagem fixa |
| Matéria-prima x tipo | `C170.CFOP`, `COD_ITEM`, `0200.TIPO_ITEM` | `CFOP IN (1101,1401,2101,2401) AND TIPO_ITEM NOT IN (01,02)` | Nenhuma | Inclui tipo e CFOP encontrados |
| Matéria-prima/revenda x CST | `C170.CFOP`, `CST_ICMS` | CFOP em quatro valores e CST fora de quatro valores | Nenhuma | Mensagem interpolada |
| Matéria-prima ST x CST | `C170.CFOP`, `CST_ICMS` | `CFOP IN (1401,2401) AND CST != 060` | Nenhuma | Mensagem interpolada |
| Revenda ST x CST | `C170.CFOP`, `CST_ICMS` | `CFOP IN (1403,2403) AND CST != 060` | Nenhuma | Mensagem interpolada |
| Tipo 07 x CFOP | `0200.TIPO_ITEM`, `C170.CFOP` | `TIPO_ITEM = 07 AND CFOP NOT IN (1407,1556)` | Item sem 0200 não entra na regra | Usa fallbacks para descrição/tipo ausentes |

As colunas retornadas seguem quase sempre o conjunto `chave`, `numDoc`, `codItem`, `descrItem`, `cfop`, campo analisado e `erro`.

### 4.4 Relatório Tipo Item x Natureza

`TipoItemxNat` não avalia sucesso/erro. Para cada C170:

- usa `C170.COD_ITEM` para localizar `0200`;
- usa `C170.COD_NAT` para localizar `0400`;
- devolve chave, documento, item, descrição, tipo e descrição da natureza;
- usa texto de fallback quando o 0200 ou 0400 não existe;
- é exibido no mesmo modal usado para erros.

Esse caso deve ser modelado como **relatório/projeção**, e não como uma condição de validação com severidade.

### 4.5 Validações estruturais fora do catálogo

O pipeline também contém validações essenciais que não são entradas de `AnalisesDisponiveis`:

- extensão `.txt` e limite de tamanho;
- arquivo vazio;
- existência do registro 0000;
- presença do CNPJ e data final válida;
- correspondência do CNPJ com uma loja do banco auxiliar;
- parsing de campos e decimais;
- associação posicional entre C100, C170 e C190;
- whitelist de modelos C100.

Essas validações protegem a integridade do contexto e devem permanecer fixas no código.

## 5. Padrões encontrados

### 5.1 CFOP + lista de CST permitidos

**Exemplos:** CFOP 1406, 1407, 1551, 1556, matéria-prima/revenda e operações com substituição tributária.

**Padrão:** selecionar itens por um ou mais CFOPs e apontar quando o CST não pertence a uma lista.

**Campos configuráveis:** CFOPs, CSTs permitidos/proibidos, mensagem, severidade, ativo, ordem e campos de saída.

**Operadores necessários:** `EQ`, `IN`, `NOT_IN`, `AND` e, se realmente desejado pelo fiscal, `ENDS_WITH` para semântica “x60”. A migração inicial deve preservar comparação exata; não deve inferir wildcard a partir do nome.

**Exceções possíveis:** item, NCM, tipo de item, loja, período, participante, situação do documento e faixas de valor, desde que esses campos estejam no contexto permitido.

**Dificuldade:** baixa.

### 5.2 CFOP + valor de imposto

**Exemplos:** CFOP 1551/1556 com `VL_ICMS > 0`; bonificações com e sem crédito.

**Padrão:** filtrar operação e comparar um campo numérico com zero ou limite.

**Campos configuráveis:** CFOPs, campo monetário, operador, limite, tolerância, CST associado e mensagem.

**Operadores necessários:** `EQ`, `GT`, `GTE`, `LT`, `LTE`, `BETWEEN`, `IS_ZERO`, `AND` e `OR`.

**Exceções possíveis:** tolerância monetária, CST, tipo de item e documento.

**Dificuldade:** baixa. Deve existir política explícita de precisão; `=== 0` não deve ser traduzido silenciosamente para uma tolerância diferente.

### 5.3 CFOP + atributo do cadastro 0200

**Exemplos:** CFOP 1551 x tipo 08, CFOP 1556 x tipo 07, matéria-prima x tipo 01/02 e a regra inversa “tipo 07 exige CFOP”.

**Padrão:** relacionar C170 a 0200 por `COD_ITEM` e avaliar um campo do cadastro.

**Campos configuráveis:** chave do lookup, campo do 0200, lista permitida, comportamento quando o cadastro não existe e campos de saída.

**Operadores necessários:** os operadores escalares, `EXISTS`, `NOT_EXISTS` e acesso seguro a campo relacionado.

**Exceções possíveis:** itens sem 0200, tipos específicos, NCM e códigos de item.

**Dificuldade:** moderada, porque a semântica de lookup ausente precisa ser única e auditável.

### 5.4 Reconciliação agregada C100 x filhos

**Exemplos:** ICMS, PIS, COFINS, IPI, desconto, mercadoria, bases e ICMS ST.

**Padrão:** comparar um campo do pai com `SUM` de um campo dos filhos e aplicar tolerância.

**Campos configuráveis:** registro pai/filho, campo esquerdo, campo agregado, função, escala, modo de arredondamento, tolerância, filtros dos filhos e política para ausência de filhos.

**Operadores/funções necessários:** `SUM`, `COUNT`, `MIN`, `MAX`, `ABS_DIFF`, `ROUND`, `GT/GTE` e filtros antes da agregação.

**Exceções possíveis:** documento sem filhos, situação do documento, CST/CFOP excluídos e tolerância por regra.

**Dificuldade:** moderada. Não deve ser implementada como extensão improvisada do executor de predicados simples.

### 5.5 Projeção e relacionamento sem erro

**Exemplo:** Tipo Item x Natureza.

**Padrão:** percorrer um registro, enriquecer por lookups e projetar colunas.

**Campos configuráveis:** registro raiz, joins, colunas, labels, ordenação, agrupamento e fallback de ausência.

**Operadores necessários:** `LOOKUP`, `SELECT`, `COALESCE`, ordenação e agrupamento.

**Dificuldade:** moderada, mas pertence a um construtor de relatórios, não ao mesmo editor de validações fiscais.

### 5.6 Validação estrutural e parser

**Exemplos:** 0000 obrigatório, CNPJ, data, layout, conversão e vínculo entre registros.

**Padrão:** garantir que o contexto seja válido antes de qualquer regra fiscal.

**Dificuldade:** não aplicável. Deve continuar fixa e coberta por testes automatizados.

### 5.7 Categorias não encontradas no catálogo atual

Apesar de alguns campos já serem parseados, não foram encontradas análises registradas para:

- alíquota (`ALIQ_ICMS`, `ALIQ_ST`, `ALIQ_IPI`, PIS ou COFINS) comparada com regra esperada;
- NCM, código de barras, gênero ou lista de serviço do 0200;
- mercadológico ou cadastro externo ao próprio SPED;
- presença/ausência de C170/C190 como apontamento fiscal — a ausência apenas faz as factories agregadas pularem a nota;
- escopo explícito por `C100.IND_OPER` ou situação por `C100.COD_SIT`;
- relacionamento com o banco VRMaster durante a execução das regras;
- severidade diferenciada: todo apontamento de validação é tratado como “erro” na estrutura atual.

Essas categorias não devem ser incluídas no primeiro escopo apenas porque o futuro modelo consegue representá-las. Devem entrar somente quando houver regra fiscal real, exemplos e testes aprovados.

## 6. Análises candidatas à parametrização

### 6.1 Facilmente parametrizáveis

As seguintes 11 regras usam condições diretas em C170. O lookup 0200 serve apenas para enriquecer a saída, não para decidir o erro:

1. CFOP 1406 x CST 060;
2. CFOP 1407 x CST 060;
3. CFOP 1551 x crédito ICMS;
4. CFOP 1551 x CST 090;
5. CFOP 1556 x crédito ICMS;
6. CFOP 1556 x CST 090;
7. bonificação com crédito x CST 000/020;
8. bonificação sem crédito x CST 090/060;
9. matéria-prima/revenda x CST 000/020/040/090;
10. matéria-prima ST x CST 060;
11. revenda ST x CST 060.

Recomendação: esse é o limite do primeiro motor configurável. Ele precisa apenas de árvore booleana controlada, campos whitelistados, comparação tipada e template de resultado.

### 6.2 Parametrizáveis com adaptação moderada

| Grupo | Análises | Motivo da adaptação |
|---|---|---|
| Lookup 0200 | CFOP 1551 x tipo 08; CFOP 1556 x tipo 07; matéria-prima x tipo 01/02; tipo 07 x CFOP | Join e política para cadastro ausente |
| C100 x C170 | Nove reconciliações registradas | Soma, precisão, tolerância e ausência de filhos |
| C100 x C190 | Valor do documento e ICMS; base ICMS não registrada | Mesmo executor agregado, com filho C190 |
| Relatório | Tipo Item x Natureza | Projeção e joins, sem semântica de erro |

### 6.3 Difíceis de parametrizar

Nenhuma das 27 análises registradas contém, hoje, algoritmo fiscal intrinsecamente complexo. A dificuldade surge do motor genérico necessário para joins e agregações, não das fórmulas atuais.

Isso não significa que toda regra futura deva ser configurável. Regras com cálculo fiscal específico, dependência de sequência de registros, estado acumulado ou múltiplas fases devem permanecer em código até existir um padrão repetido e testável.

### 6.4 Melhor manter fixas

- validações de estrutura e layout;
- parsers e coerção de tipos;
- associação C100→C170/C190;
- identificação de loja e período;
- seleção dos modelos de documento processados;
- regras críticas sem padrão repetido ou sem representação segura no DSL;
- mecanismos de persistência, versionamento e isolamento de execução.

## 7. Análises que devem continuar fixas

Além dos elementos estruturais acima, recomenda-se manter uma categoria explícita de regra `FIXED_CODE` para:

- validações essenciais do arquivo;
- regras que precisem de algoritmo TypeScript especializado;
- regras cuja flexibilização possa permitir desativar uma garantia fiscal obrigatória;
- adaptações temporárias que ainda não demonstraram padrão estável.

Uma regra fixa pode aparecer na futura tela como somente leitura, com nome, descrição, severidade e histórico de execução, mas sem editor de condição.

## 8. Modelo conceitual de configuração

### 8.1 Seções da futura tela

1. **Identificação**
   - código imutável;
   - nome;
   - descrição;
   - ativa/inativa;
   - tipo de análise;
   - origem: fixa ou configurável;
   - severidade: erro, alerta ou informativo;
   - ordem de execução;
   - grupo de apresentação.
2. **Escopo e fonte**
   - registro raiz;
   - registros relacionados;
   - entrada, saída ou ambos;
   - modelos de documento aplicáveis;
   - política para registro relacionado ausente.
3. **Condições**
   - grupos `AND`, `OR` e `NOT`;
   - campo tipado;
   - operador;
   - valor ou lista;
   - comparação campo a campo;
   - configuração agregada quando o tipo permitir.
4. **Exceções**
   - nome/descrição;
   - condição estruturada;
   - ativa/inativa;
   - ordem/prioridade;
   - período de vigência opcional.
5. **Resultado**
   - campos exibidos;
   - label e tipo;
   - formatação;
   - ordenação e agrupamento;
   - mensagem por apontamento;
   - totalizadores.
6. **Teste e publicação**
   - arquivo SPED de referência;
   - prévia dos apontamentos;
   - comparação com versão publicada;
   - validação, aprovação e publicação.

### 8.2 Tipos iniciais de regra

| Tipo | Uso | Executor dedicado |
|---|---|---|
| `ITEM_PREDICATE` | CFOP/CST, valor e listas no C170 | Avaliador booleano por item |
| `LOOKUP_PREDICATE` | Condição que usa 0200/0400 | Avaliador por item com lookup seguro |
| `AGGREGATE_RECONCILIATION` | C100 versus soma C170/C190 | Avaliador de agregação/tolerância |
| `REPORT_PROJECTION` | Tipo Item x Natureza | Projetor de linhas, sem severidade de erro |
| `FIXED_CODE` | Parser e regras especializadas | Implementação TypeScript registrada |

### 8.3 Operadores recomendados

- Texto/código: `EQ`, `NEQ`, `IN`, `NOT_IN`, `STARTS_WITH`, `ENDS_WITH`.
- Número: `EQ`, `NEQ`, `GT`, `GTE`, `LT`, `LTE`, `BETWEEN`, `IS_ZERO`.
- Presença: `IS_NULL`, `NOT_NULL`, `EXISTS`, `NOT_EXISTS`.
- Lógica: `AND`, `OR`, `NOT` e grupos aninhados com limite de profundidade.
- Agregação: `SUM`, `COUNT`, `MIN`, `MAX`, `ABS_DIFF`, escala, arredondamento e tolerância.

Expressões regulares e código livre não são recomendados na primeira versão.

### 8.4 Exemplos derivados do código atual

Regra simples equivalente ao CFOP 1406:

```json
{
  "type": "ITEM_PREDICATE",
  "root": "C170",
  "when": {
    "all": [
      { "field": "C170.CFOP", "operator": "EQ", "value": "1406" },
      { "field": "C170.CST_ICMS", "operator": "NOT_IN", "values": ["060"] }
    ]
  },
  "message": "CFOP 1406 exige CST = 060, mas encontrado {{C170.CST_ICMS}}"
}
```

Reconciliação equivalente ao ICMS C100 x C170:

```json
{
  "type": "AGGREGATE_RECONCILIATION",
  "parent": "C100",
  "children": "C170",
  "left": { "field": "C100.VL_ICMS" },
  "right": { "aggregate": "SUM", "field": "C170.VL_ICMS" },
  "comparison": {
    "operator": "ABS_DIFF_GTE",
    "value": 0.01,
    "scale": 2,
    "rounding": "HALF_UP"
  },
  "onMissingChildren": "SKIP"
}
```

Esses exemplos são modelos conceituais; não representam formato já implementado.

## 9. Proposta de estrutura técnica futura

### 9.1 Princípios

1. Não executar JavaScript, SQL, `eval` ou expressão arbitrária fornecida pelo usuário.
2. Usar AST/DSL limitada, validada e compilada para avaliadores conhecidos.
3. Manter parser e contexto normalizado como camada fixa.
4. Versionar toda regra publicada de forma imutável.
5. Isolar falha por regra e registrar diagnóstico sem interromper regras independentes.
6. Preservar as regras atuais em modo fixo até comprovar paridade.
7. Usar somente o PostgreSQL auxiliar; nenhuma alteração no VRMaster.

### 9.2 Componentes sugeridos no NestJS

- `SpedContextBuilder`: encapsula o parse atual e produz um contexto tipado.
- `SpedRuleRegistry`: reúne regras fixas e versões configuráveis publicadas.
- `SpedRuleCompiler`: valida a DSL e produz um plano de execução imutável.
- `ItemPredicateEvaluator`: executa condições simples.
- `LookupPredicateEvaluator`: resolve 0200/0400 com política explícita de ausência.
- `AggregateReconciliationEvaluator`: executa soma, arredondamento e tolerância.
- `FixedSpedRuleAdapter`: adapta as análises TypeScript atuais ao mesmo contrato de saída.
- `SpedRuleExecutionService`: aplica limites, mede duração, isola falhas e persiste resultado.
- `SpedRuleValidationService`: valida campos, tipos, operadores, templates e referências.
- `SpedRuleTestService`: executa draft em arquivo já enviado, sem publicar resultado oficial.

### 9.3 Modelo de dados conceitual no PostgreSQL auxiliar

| Entidade Prisma sugerida | Campos principais | Finalidade |
|---|---|---|
| `SpedRule` | `id`, `analysisTypeId`, `code`, `name`, `description`, `kind`, `source`, `severity`, `active`, `executionOrder`, `currentVersionId`, timestamps | Identidade estável e estado operacional |
| `SpedRuleVersion` | `id`, `ruleId`, `version`, `status`, `definition Json`, `resultDefinition Json`, `checksum`, `createdBy`, `approvedBy`, `createdAt`, `publishedAt` | Versão imutável da condição e saída |
| `SpedRuleException` | `id`, `ruleVersionId`, `name`, `description`, `condition Json`, `active`, `order`, vigência | Exceções legíveis e auditáveis |
| `SpedRuleAuditLog` | `id`, `ruleId`, `ruleVersionId`, `action`, `before Json`, `after Json`, `userId`, `createdAt` | Auditoria de criação, alteração, publicação, rollback e ativação |
| `SpedRuleTestRun` | `id`, `ruleVersionId`, `arquivoAnaliseId`, `status`, `summary Json`, `issues Json`, `durationMs`, `errorMessage`, `createdBy`, `createdAt` | Dry-run de uma versão em arquivo existente |
| `SpedRuleExecution` | `id`, `ruleVersionId`, `arquivoAnaliseId`, `analysisResultId`, `status`, `issueCount`, `durationMs`, `errorMessage`, `executedAt` | Rastreabilidade da versão realmente executada |

Recomendação de modelagem: manter cabeçalho, versão, auditoria e execução relacionais; armazenar a árvore de condições em JSON validado por schema. Normalizar cada nó lógico em tabelas tende a tornar grupos `AND/OR` difíceis de editar e versionar.

`AnalysisType` e `AnalysisField` podem continuar como identidade/apresentação pública. Uma futura `SpedRule` pode referenciar `AnalysisType`, evitando duplicar o conceito visível no relatório.

### 9.4 Versionamento, publicação e rollback

- Edição ocorre em versão `DRAFT`.
- Uma versão publicada torna-se imutável e recebe checksum.
- `SpedRule.currentVersionId` aponta para a versão efetiva.
- Cada execução persiste `ruleVersionId` e checksum.
- Rollback troca o ponteiro para uma versão publicada anterior; não reescreve histórico.
- Desativação impede novas execuções, mas preserva resultados e versões.
- Mudanças fiscais devem exigir aprovação por usuário diferente do autor, se o modelo de permissões permitir.

### 9.5 Segurança contra regra mal configurada

- whitelist de registros e campos baseada nos tipos do parser;
- compatibilidade obrigatória entre tipo do campo, operador e valor;
- limites de profundidade, número de condições, exceções e linhas retornadas;
- compilação antes de publicar;
- template de mensagem sem execução de código;
- timeout/orçamento por regra;
- isolamento de exceção por regra;
- estado de execução `FAILED` com mensagem administrativa;
- regras fixas críticas não desativáveis pela tela;
- dry-run obrigatório para publicação;
- modo shadow antes de substituir regra fixa.

### 9.6 Convivência entre regras fixas e configuráveis

O registro de execução deve aceitar duas origens:

- `FIXED_CODE`: handler TypeScript versionado com a aplicação;
- `CONFIGURABLE`: versão publicada no PostgreSQL auxiliar.

No início, a regra configurável roda em shadow mode e não substitui o resultado oficial. Após comparação e aprovação fiscal, a regra fixa correspondente pode ser desativada no registry de aplicação, mantendo rollback simples.

### 9.7 Teste em arquivo SPED já enviado

O arquivo selecionado deve ser relido pelo mesmo parser fixo a partir do storage configurado. O serviço de teste deve:

1. verificar permissão e acesso ao `ArquivoAnalise`;
2. localizar o arquivo pelo metadado de storage;
3. reconstruir o mesmo contexto de análise;
4. compilar a versão draft;
5. executar sem alterar `AnalysisResult` oficial;
6. limitar quantidade de linhas e tempo;
7. mostrar resultado da versão atual, resultado draft e diferenças;
8. registrar o teste em `SpedRuleTestRun`.

Arquivos legados sem metadado completo exigiriam uma política explícita de localização. Nenhuma leitura ou alteração no VRMaster é necessária.

## 10. Riscos e mitigações

| Risco | Efeito | Mitigação recomendada |
|---|---|---|
| Configuração fiscal incorreta | Falso negativo ou crédito/tratamento indevido | Aprovação em duas etapas, regra publicada imutável, testes e regras críticas fixas |
| Falso positivo | Volume excessivo e perda de confiança | Dry-run, severidade, amostra histórica, exceções auditadas e métricas por regra |
| Falso negativo | Problema fiscal não apontado | Shadow mode, comparação com baseline e cobertura de casos limite |
| Semântica ambígua de “x60” | Mudança involuntária de `060` exato para qualquer sufixo `60` | Operador explícito e seed que preserve igualdade exata inicialmente |
| Precisão monetária | Divergência por arredondamento | Escala, modo de arredondamento e tolerância obrigatórios por executor agregado |
| Cadastro 0200 ausente | Crash ou regra ignorada sem transparência | Política configurada: erro, skip ou fallback; nunca acesso implícito inseguro |
| Uma regra quebra todas | Arquivo fica com status de erro e análises seguintes não executam | Isolamento por regra, status individual e distinção entre regra crítica e não crítica |
| Performance | Muitas regras percorrem todas as notas e itens repetidamente | Compilar plano, agrupar regras por registro/CFOP e impor limites; medir antes de otimizar |
| Tela excessivamente complexa | Configuração incorreta e baixa adoção | Templates por tipo de regra, modo simples e recursos avançados progressivos |
| Motor genérico difícil de manter | DSL vira linguagem de programação | Tipos fechados de regra e operadores limitados; regra fora do padrão fica em código |
| Quebra de compatibilidade do resultado | Frontend não encontra colunas ou resumo | Contrato de saída versionado e validação de `resultDefinition` |
| Colisão de código | Resultados vinculados ao tipo errado | Unicidade validada antes de publicar e correção fiscalmente revisada do catálogo atual |
| Falta de reprodutibilidade | Resultado antigo não pode ser explicado | Persistir versão, checksum, parâmetros e versão do parser |
| Alteração sem auditoria | Dificuldade de responsabilização | Audit log append-only com usuário, antes/depois e motivo |
| Ativação enganosa | UI mostra inativo, mas execução continua | Tornar o registry a única fonte de seleção; não reutilizar `active` apenas como metadado |
| Migração big bang | Regressão em regras atuais | Fases, seeds equivalentes, shadow mode e rollback por regra |

## 11. Estratégia de implementação em fases

### Fase 1 — Catálogo canônico e observabilidade

- validar este inventário com a equipe fiscal;
- criar contrato TypeScript explícito para regras fixas, sem mudar a lógica;
- registrar origem, versão de código, duração e falha por regra;
- criar tabelas de metadados/versionamento no PostgreSQL auxiliar, ainda sem dirigir a execução;
- adicionar testes de caracterização para todas as regras atuais;
- corrigir inconsistências de catálogo somente em tickets separados e aprovados.

### Fase 2 — Piloto de predicados simples

- implementar DSL limitada para `ITEM_PREDICATE`;
- cadastrar por seed as 11 regras simples de C170 com semântica idêntica;
- executar regra fixa e configurável em shadow mode;
- comparar quantidade e conteúdo dos apontamentos;
- não permitir edição pela UI nesta fase.

### Fase 3 — Administração controlada

- criar tela para ativar/desativar, editar listas, mensagens e exceções;
- oferecer templates em vez de editor de expressão livre;
- implementar draft, aprovação, publicação, auditoria e rollback;
- limitar permissões a perfil administrativo/fiscal específico.

### Fase 4 — Teste sobre arquivo e comparação

- selecionar `ArquivoAnalise` já armazenado;
- executar versão draft sem alterar resultado oficial;
- mostrar diff entre versão publicada, draft e baseline fixo;
- bloquear publicação quando a configuração for inválida;
- definir critérios formais de paridade e aceite fiscal.

### Fase 5 — Lookups, agregações e relatórios

- adicionar `LOOKUP_PREDICATE` para as quatro regras de tipo de item;
- adicionar executor agregado para C100↔C170/C190;
- avaliar separadamente o construtor de relatórios para `TipoItemxNat`;
- migrar apenas famílias com paridade comprovada;
- manter regras específicas no registry fixo.

## 12. Recomendações finais

1. Começar pelas 11 regras simples de C170; elas oferecem o melhor ganho com menor risco.
2. Não criar um motor fiscal genérico irrestrito. Usar tipos fechados de regra e DSL sem código livre.
3. Manter parser, estrutura e regras críticas fixos.
4. Separar validação, relatório e falha estrutural; hoje todos convergem parcialmente para `errors`.
5. Tornar versão/checksum parte obrigatória do resultado antes de permitir edição de regras.
6. Não usar `AnalysisType.active` como controle até que o executor o respeite de forma transacional e auditável.
7. Resolver, com validação fiscal, as inconsistências encontradas antes de gerar seeds:
   - código duplicado `BaseICMSC100xC190`;
   - semântica textual “x60/x90” versus valores exatos;
   - descrições divergentes de 1.551 e crédito ICMS;
   - chave `cstIcms` diferente de `cstICMS` nas bonificações;
   - ordem duplicada de campos na regra de revenda ST;
   - tipos monetários declarados como `int`;
   - descrição com erro de digitação em valor do documento.
8. Criar testes de caracterização com arquivos anonimizados representando cada regra antes de qualquer migração de execução.
9. Implementar shadow mode e rollback por regra; nunca substituir todas as regras de uma vez.
10. Manter toda configuração no PostgreSQL auxiliar do PDT Connect. O VRMaster não precisa e não deve ser alterado.

## Apêndice A — Arquivos consultados

### Fluxo, persistência e frontend

- `apps/api/src/analysis/analysis.controller.ts`
- `apps/api/src/analysis/analysis.module.ts`
- `apps/api/src/analysis/analysis.service.ts`
- `apps/api/src/analysis/sped.service.ts`
- `apps/api/src/analysis/sped-storage.service.ts`
- `apps/api/src/analysis/exceptions/sped-validation.exception.ts`
- `apps/api/src/analysis/entities/arquivo-analise.entity.ts`
- `apps/api/prisma/schema.prisma`
- `apps/web/src/pages/fiscal/obrigacoes/RelatorioSPEDUpload.tsx`
- `apps/web/src/pages/fiscal/obrigacoes/RelatorioSPEDAnalises.tsx`
- `apps/web/src/components/table/SimpleTable.tsx`

### Parsers e utilitários

- `apps/api/src/analysis/parsers/types.ts`
- `apps/api/src/analysis/parsers/registro-0000.parser.ts`
- `apps/api/src/analysis/parsers/registro-0200.parser.ts`
- `apps/api/src/analysis/parsers/registro-0400.parser.ts`
- `apps/api/src/analysis/parsers/registro-c100.parser.ts`
- `apps/api/src/analysis/parsers/registro-c170.parser.ts`
- `apps/api/src/analysis/parsers/registro-c190.parser.ts`
- `apps/api/src/analysis/utils/parse-decimal.ts`
- `apps/api/src/analysis/utils/createC100C170Comparison.ts`
- `apps/api/src/analysis/utils/createC100C190Comparison.ts`
- `apps/api/src/analysis/utils/getOrCreateAnalysisType.ts`
- `apps/api/src/analysis/utils/ensureAnalysisFields.ts`

### Catálogo e regras

- `apps/api/src/analysis/analisesSped/analises-disponiveis.ts`
- todos os arquivos em `apps/api/src/analysis/analisesSped/c100/`
- todos os arquivos em `apps/api/src/analysis/analisesSped/c170/`
- `apps/api/src/analysis/analisesSped/reports/tipoItemxNat.ts`
- `apps/api/src/analysis/validations/validar-pis-c100-c170.ts`
