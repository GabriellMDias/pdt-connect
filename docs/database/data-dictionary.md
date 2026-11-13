# Dicionário de Dados

O Dicionário mantém metadados persistidos para Reports, Dashboards e futuros consumidores. Ele não modifica tabelas, colunas ou registros das fontes. As únicas fontes são `VRMASTER` e `PDT_CONNECT`.

A [referência de engenharia](../references/database/README.md) reaproveita o generator DMMF e as anotações existentes de `Store`, acrescentando significado, classificação e estrutura de todas as tabelas mantidas pelo PDT. O manifesto de sincronização e a precedência administrativa descritos abaixo permanecem iguais.

## Administração

Abra **Configurações > Dicionário de Dados**. A lista de entidades fica à esquerda; campos e relações da entidade selecionada ficam à direita. Fonte, status e busca filtram o catálogo. Edição de entidade, campo e relação manual usa modais, sem formulários no fim da página.

- **Importar**: escolha fonte/schema/objeto, confira campos e relações detectados e confirme. Nenhum metadado é criado no preview.
- **Atualizar estrutura**: reconsulta a fonte, adiciona campos e relações novos e sinaliza os indisponíveis, preservando ajustes manuais. Não apaga IDs utilizados por Reports/Dashboards.
- **Sincronizar PDT**: reconcilia o catálogo com o manifesto Prisma da versão instalada. É uma ação de recuperação; a sincronização também ocorre automaticamente ao iniciar a API.
- Campos de label/descrição definidos no Prisma aparecem protegidos na interface. Para alterá-los, edite a anotação e gere novamente a aplicação. Os demais metadados continuam editáveis.
- Relações detectadas são derivadas da fonte e podem ser ativadas/desativadas. A estrutura só pode ser editada nas relações manuais.

Permissões: `data-dictionary:consultar` permite leitura; `data-dictionary:manter` permite importação, sincronização e manutenção. O bypass global de admin `id=0` permanece.

## Metadados no schema Prisma

Use comentários de documentação `///` imediatamente antes do model ou campo. Comentários `//` comuns não são anotações do Dicionário.

```prisma
/// @dictionary.label Lojas
/// @dictionary.description Lojas utilizadas nos filtros e permissões.
model Store {
  /// @dictionary.label Código da loja
  /// @dictionary.description Identificador utilizado nas integrações.
  id Int @id
  // Demais campos existentes...
}
```

O exemplo completo está **somente no model `Store`**, em `apps/api/prisma/schema.prisma`. Os demais models continuam sendo descobertos automaticamente, recebem nomes humanizados inicialmente e podem ser curados na interface. Para a documentação de engenharia, todas as tabelas e colunas possuem metadados semânticos separados, com [cobertura verificável](README.md), sem sobrescrever a curadoria administrativa.

Anotações suportadas:

| Anotação | Aplicação | Comportamento |
| --- | --- | --- |
| `@dictionary.label` | Model/campo | Nome amigável, até 200 caracteres |
| `@dictionary.description` | Model/campo | Descrição, até 2.000 caracteres |
| `@dictionary.sensitive true` | Model/campo | Protege campos contra uso em lookups; no model, é herdado pelos campos |
| `@dictionary.sensitive false` | Campo/model | Exceção explícita à proteção herdada/padrão; não libera nomes reconhecidos como credenciais |

Anotações desconhecidas, duplicadas, vazias ou inválidas interrompem a geração com erro. Texto de documentação sem `@dictionary.` permanece documentação normal.

As anotações de label/descrição têm precedência sobre a edição manual. Sem anotação, a sincronização preserva label/descrição curados. Remover uma anotação libera a edição na interface e conserva seu último valor, sem apagar informação.

## Sincronização automática PDT_CONNECT

```mermaid
flowchart LR
  S[schema.prisma] --> G[prisma generate / DMMF]
  G --> M[Manifesto compilado com a API]
  M --> B[Bootstrap ou sincronização administrativa]
  C[Catálogo PostgreSQL: existência, tipos e PK] --> B
  B --> T[Transação de reconciliação]
  T --> D[Entidades, campos e relações persistidos]
  D --> U[Reports / Dashboards / Administração]
```

O generator `apps/api/prisma/data-dictionary-generator.cjs` usa o DMMF fornecido pelo Prisma, sem tentar interpretar o schema com regex. `@map`, `@@map`, schemas explícitos, chaves e relações compostas são preservados. O artefato `src/data-dictionary/generated/prisma-dictionary.ts` é gerado e não deve ser editado ou versionado.

O build, o postinstall e o início de `start:dev` geram o manifesto. Depois de mudar anotações durante uma sessão de desenvolvimento já aberta, execute os comandos abaixo em `apps/api` e reinicie a API:

```sh
pnpm exec prisma generate --schema prisma/schema.prisma
pnpm run start:dev
```

Em produção, gere a aplicação, aplique migrations e inicie a API. **Uma alteração física exige a migration normal do Prisma**; sincronizar o Dicionário nunca aplica DDL. O catálogo é reconciliado no bootstrap, não por polling ou trigger a cada edição externa do banco. O botão de sincronização usa o manifesto instalado, não relê um schema editado sem nova geração.

A transação possui timeout de 120 segundos e lock compartilhado entre sincronizações/importações para evitar concorrência entre réplicas. Se falhar, todas as alterações de metadados são revertidas; a API continua disponível, registra erro sanitizado e expõe status para recuperação. O status é local à instância da API, não um histórico distribuído de jobs.

### Preservação e indisponibilidade

- Entidades/campos já importados são adotados pelo nome físico sem trocar IDs.
- Models/campos gerenciados preservam IDs ao mudar `@@map`/`@map`, enquanto o nome lógico Prisma permanecer estável.
- Labels não anotados, formatos, ordem, tipos lógicos curados e estado ativo são preservados.
- Campos/tabelas removidos recebem `isPresent=false`, em vez de exclusão física. Ao reaparecer, seus metadados são reutilizados.
- Não se infere que dois models ou campos com **nomes lógico e físico alterados simultaneamente** são o mesmo objeto. Essa alteração exige revisão para preservar referências com segurança.

## Relações

Na introspecção PostgreSQL, as FKs entrantes e saíntes são lidas de `pg_catalog`, respeitando schemas permitidos e acesso SELECT aos dois objetos. Chaves compostas são uma única relação com todos os pares ordenados em `fieldPairs`, não várias relações independentes. PKs/índices únicos não parciais permitem identificar cardinalidade um-para-um.

A relação automática é persistida quando **ambas as entidades e seus campos já existem no Dicionário**. Importar a tabela de destino depois também detecta a relação entrante. Não são importadas tabelas extras silenciosamente. Objetos sem FK física podem receber relações manuais.

Para models Prisma, o manifesto fornece as relações explícitas com `fields/references`. A sincronização adota relações equivalentes previamente introspectadas, evitando duplicação. IDs de entidades/campos formam a identidade das relações Prisma novas, preservando curadoria em renomeações físicas. Relações muitos-para-muitos implícitas não são inventadas como FKs diretas; uma tabela de associação explícita pode ser descrita normalmente.

`origin` distingue `MANUAL`, `POSTGRES` e `PRISMA`; `isPresent` distingue existência da fonte de `active`, que é a escolha administrativa. Uma relação desativada não é reativada por nova sincronização. Metadados de relações compostas não significam que todos os futuros consumidores já suportem joins compostos automaticamente.

## Segurança e compatibilidade

- A introspecção VRMASTER/PDT_CONNECT usa os adapters centrais, consultas fixas, bind parameters, allowlist, transação read-only e timeout.
- O sincronizador Prisma usa somente consultas fixas ao catálogo do banco da própria API. Prisma grava **metadados**, não executa SQL arbitrária de Reports/Dashboards.
- Senhas, tokens, segredos, strings de conexão e payloads técnicos conhecidos (incluindo logs de scripts/jobs) ficam ocultos e indisponíveis para lookups por padrão. A classificação é conservadora, mas não substitui revisão dos dados nem roles read-only/RLS.
- Campos sensíveis não podem ser liberados apenas marcando `visible=true` na interface. O backend valida essa regra e a presença dos metadados.
- Parâmetros de loja continuam seguindo as permissões existentes; `prismaModel=Store` e `prismaField=id` mantêm o vínculo mesmo com mapeamentos físicos.
- Proteção de lookup não equivale a row-level security para qualquer SQL arbitrária. Mantenha roles PostgreSQL dedicadas e restritas para execução de consultas.
- A POC não é importada e não participa do runtime.

## API e migration

Endpoints relativos a `/api/data-dictionary`:

| Método/caminho | Uso |
| --- | --- |
| `GET introspection/schemas` | Schemas permitidos |
| `GET introspection/objects` | Tabelas/views |
| `POST introspection/preview` | Campos e FKs sem persistência |
| `GET entities`, `GET entities/:id` | Catálogo e detalhe |
| `POST entities/import` | Confirmação de importação |
| `POST entities/:id/refresh` | Atualização física dos metadados |
| `PATCH entities/:id`, `PATCH fields/:id` | Curadoria |
| `GET/POST relations`, `PATCH relations/:id` | Relações e ativação |
| `GET sync/status` | Estado da sincronização Prisma |
| `POST sync/pdt-connect` | Reconciliação administrativa |

Migration da revisão: `20260921220000_data_dictionary_sync`. Adiciona presença, vínculo Prisma, metadados do schema, sensibilidade, origem/identidade e pares das relações. Não há alteração nas tabelas de negócio ou na fonte VRMASTER.

## Diagnóstico

- **Catálogo PDT vazio/incompleto**: confira migrations, geração do manifesto e status da sincronização. Models sem tabela física ficam indisponíveis; não são criadas tabelas automaticamente.
- **Label bloqueado na interface**: existe anotação no schema. Edite a anotação, gere e reinicie a API.
- **Relação não apareceu**: confirme FK/relação Prisma explícita, importação dos dois lados, schemas permitidos, campos presentes e não sensíveis.
- **Entidade indisponível**: restaure a estrutura física ou ajuste o schema/migration antes de atualizar metadados.
- **Fonte recusada**: verifique as roles read-only e a configuração dos adapters; não desabilite proteções de produção para contornar o erro.

## Validação reproduzível

Em `apps/api`:

```sh
pnpm exec prisma validate --schema prisma/schema.prisma
pnpm exec prisma generate --schema prisma/schema.prisma
pnpm exec jest --runInBand data-dictionary report-data-sources report-parameters.service
node --test prisma/data-dictionary-generator.test.cjs
node -r ts-node/register/transpile-only -r tsconfig-paths/register test/postgres-catalog.integration.cjs
pnpm run test:data-dictionary:integration
```

Em `apps/web`:

```sh
pnpm run test:data-dictionary
node src/pages/configuracoes/data-dictionary/DataDictionary.browser-test.cjs
node src/pages/configuracoes/data-dictionary/DataDictionaryPage.browser-test.cjs
pnpm exec eslint src/pages/configuracoes/data-dictionary
pnpm run build
```

O teste `test:data-dictionary:integration` exige um `DATABASE_URL` local. Ele usa PrismaPg/PostgreSQL reais, cria tabelas e sequências em um schema aleatório dentro de uma transação e faz rollback obrigatório ao terminar. Valida sincronização, importação, FKs compostas, curadoria e renomeações sem persistir fixtures no banco da aplicação.

Os testes de browser isolados usam componentes reais e respostas simuladas; não substituem homologação das permissões/credenciais específicas do ambiente VRMASTER.

### Fechamento validado em 2026-09-22

- 63 testes Jest do Dicionário/fontes/Parameters e 6 testes do generator aprovados.
- Teste isolado com PrismaPg/PostgreSQL reais aprovado, com rollback integral das fixtures.
- 3 testes Web de contrato/apresentação e os dois testes Chromium de modais/workspace aprovados, incluindo recuperação de falha do bootstrap, cancelamento de respostas antigas e manutenção da área disponível.
- `prisma validate`, `prisma generate`, build API e build Web aprovados. Migration `20260921220000_data_dictionary_sync` aplicada no banco local (85 migrations no total, sem pendências).
- Sincronização executada duas vezes no catálogo local: 72 entidades, 807 campos e 101 relações Prisma, nenhum model indisponível; IDs existentes preservados e nenhuma duplicação. As duas execuções levaram aproximadamente 1,8 segundo no ambiente local (não é um benchmark de produção).
- Introspecção read-only e refresh dos três objetos VRMASTER já cadastrados aprovados, com relações detectadas e curadoria preservada. Somente os metadados do Dicionário foram gravados.
- Lint API sem erros e lint da pasta Web do Dicionário aprovado. O lint global Web ainda retorna 21 erros fora deste módulo (`StoreMultiSelect`, contextos de notificações/metadados, telas de estoque/fiscal e serviço de notificações).
- Suíte API completa: 637 testes aprovados, 13 ignorados e 12 falhos em testes antigos de `snk-api`, `cost-centers`, `expenses`, `stores`, `departments` e `cost-center-comparative`, por providers ausentes nos módulos de teste. Esses arquivos não foram alterados nesta revisão.
- Build Web mantém o aviso de bundle maior que 500 kB; não houve alteração de code splitting global nesta tarefa.

Não há dependência de runtime da POC e nenhum arquivo da referência foi alterado.
