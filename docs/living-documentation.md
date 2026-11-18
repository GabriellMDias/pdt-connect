# Documentação viva

A referência é produzida pelo código e pelas migrations, com significado mantido junto ao domínio. Os guias descrevem decisões, regras e operação. O [catálogo](catalog.md) identifica a área responsável, sem criar uma cópia do mesmo conteúdo para cada público.

| Assunto | Fonte canônica | Saída |
| --- | --- | --- |
| Estrutura PostgreSQL | Migrations Prisma e bootstrap `pdtconnect` da API | [Tabelas, colunas, tipos, chaves, restrições e índices](references/database/README.md) |
| Significado dos dados | `apps/api/prisma/documentation/*.json`, anotações existentes de `Store` e metadados SQLite junto aos apps | Mesma referência de bancos, com classificação, ciclo de vida e ausência |
| SQLite | As 39 migrations Mobile e o inicializador de produtos do Display | Mesma referência, separada por banco |
| UI compartilhada | Exports e tipos TypeScript + `components.docs.json` de cada cliente; exemplos Web selecionados em TSX tipado/testado | [Catálogo e inventário de componentes](references/components/README.md) |
| API | Decorators dos controllers e classes `*.dto.ts`; Swagger Nest isolado para os domínios cobertos | [Rotas, contratos e validações declaradas](references/api/README.md) |
| Uso e operação | Markdown neste diretório | [Guias por assunto](catalog.md) |

## Gerar e verificar

Após `pnpm install --frozen-lockfile`, use **Node.js 24** para estas ferramentas, validado em 24.13.0. Isso é um requisito da ferramenta de documentação que usa `node:sqlite`; não altera o runtime Node 20 da imagem de produção.

```sh
pnpm docs:generate
pnpm docs:check
pnpm docs:test
```

Opcionalmente, com Docker disponível, `pnpm docs:postgres16` cria seu próprio PostgreSQL 16 descartável em porta aleatória de loopback, reaplica as migrations/bootstrap e compara a estrutura com o catálogo. Não aceita uma URL de banco existente e remove o contêiner que criou ao terminar. Pode precisar baixar a imagem `postgres:16`.

Os comandos partem da raiz. O primeiro atualiza as referências versionadas; o segundo regenera em memória e falha diante de mudanças, lacunas, metadados obsoletos ou links locais inválidos; o terceiro verifica os validadores. A configuração Prisma específica não carrega `.env`. PostgreSQL é reconstruído com o PGlite já usado nos testes, sem conexão externa, e SQLite usa bancos efêmeros em memória. Os dados de seed presentes nas migrations/bootstrap são executados apenas nesses bancos e não entram nas saídas. Não há leitura de dados de negócio, portas abertas ou inicialização do AppModule. As exportações Swagger usam `apps/api/scripts/controller-openapi.cjs`, um contexto Nest de reflexão sem executar os providers de negócio.

O manifesto em `references/manifest.json` registra arquivos e hashes. Saídas não incluem data de execução nem caminhos absolutos do checkout e normalizam finais de linha para manter estabilidade entre Windows e Linux. Mudanças devem passar por revisão do diff, especialmente descrições e material potencialmente sensível em exemplos/decorators. [Evidência desta entrega](validation/2026-11-12-living-documentation.md).

## Limites da evidência

- O catálogo descreve a estrutura resultante das migrations deste commit. Não atesta a estrutura aplicada em ambientes existentes. O PGlite é PostgreSQL embarcado e não substitui a homologação das migrations no PostgreSQL 16 usado em produção.
- O dicionário administrativo do produto continua com suas fontes `PDT_CONNECT` e `VRMASTER`, IDs e curadoria. Metadados de engenharia não são enviados à sua sincronização. Tabelas nativas do ERP são propriedade externa; o catálogo cobre o banco próprio, os SQLite e as quatro tabelas do schema `pdtconnect` criadas pelo PDT. Inventariar todo o ERP exigiria outra fonte e outro escopo.
- Os dezessete OpenAPI parciais derivam dos decorators reais e cobrem 107 operações verificadas em HTTP. O Display tem contratos para o dispositivo, a administração do cadastro e as releases. Centros de custo incluem tipos de rateio, importações VRMaster/Sankhya e comparativo de vendas. Departamentos e lojas incluem cadastro e importação; o executor SQL Sankhya tem prova de sessões, conversões e erros. Despesas registram falhas legadas de criação e roteamento. Permissões registram acesso, escopos e rollback; parâmetros registram tipos, fallback e máscara dos segredos reconhecidos. Seções de menu registram hierarquia/exclusão; conta registra perfil sem hash e troca de senha; notificações registram vínculos e frames SSE reais. O inventário geral inclui `@Sse` como GET e o plano acompanha a cobertura restante. [Contratos da API](api/README.md) · [Validação](testing.md) · [Plano](implementation-plan.md)
- Os schemas JSON passam por validação Ajv. Para arquivos do Display, os testes verificam os MIME declarados, bytes, headers, intervalo e ETag; não tratam o binário como JSON. A ponte com o cache usa o cliente, arquivos e SQLite do app, com adapters para as interfaces nativas.
- O catálogo UI inclui fontes, exports, tipos locais, responsabilidades e orientações. Dez [exemplos Web](components/README.md#exemplos-verificáveis), incluindo GridForm, MultiSelect e as [modais de confirmação/detalhes](components/dialogs.md), vêm de fontes TSX, verificadas por tipos e navegador com dados sintéticos e sem API/rede externa. A geração apenas apresenta o código em Markdown, sem executá-lo. Os trechos legados com `code` continuam estáticos. Isso não certifica acessibilidade completa, aparelhos ou o contexto de todo consumidor.

A [CI localmente preparada](ci.md) executa as verificações das fontes. O [ADR 0006](adr/0006-documentacao-viva-e-catalogos.md) registra a adaptação dos princípios Orion à estrutura atual.

## Portal local

Após instalar as dependências com Node 24, rode `pnpm docs:serve` na raiz e abra [127.0.0.1:5173/docs](http://127.0.0.1:5173/docs). O Vite usa uma porta fixa de loopback em modo dedicado e lê os guias Markdown e as referências geradas diretamente do checkout. Para atualizar uma referência, altere sua fonte e regenere o artefato com `pnpm docs:generate`.

Busque por título, caminho, texto de uma seção, nome de tabela, coluna, componente ou rota. Os filtros permitem pesquisar só na API, nos bancos de dados, nos componentes ou nas demais coleções. A busca ignora acentos e limita a resposta aos 40 primeiros resultados. Cada resultado de seção abre o título correspondente e cada resultado OpenAPI abre a operação. O Vite cria o índice em memória a partir das mesmas fontes que renderiza. [Documentação viva do Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/living-documentation.md#information-architecture)

Os dezessete OpenAPI parciais permitem consultar operações, parâmetros, respostas e schemas e baixar os JSONs originais, incluindo a mídia do stream SSE. A busca nessas especificações cobre método, caminho, resumo e descrição. Links para código abrem a `main` no GitHub, que pode ter outra revisão.

O [catálogo de tabelas](database/tables.md) filtra por banco e pesquisa nomes, domínios, responsáveis e descrições. A lista apresenta até 24 tabelas por página. O [índice em JSON](references/database/tables.json) deriva das mesmas fontes do dicionário e informa a referência de cada tabela. Cada página individual renderiza a seção correspondente do Markdown gerado, com o ciclo de vida, colunas, defaults físicos e restrições. O identificador da página inclui banco, schema e nome.

As [demonstrações Web](components/previews.md) executam os dez exemplos tipados a partir do catálogo e da montagem de teste. O portal carrega um exemplo por vez em um quadro de origem isolada, com política de conteúdo que bloqueia `fetch`, XHR e o envio de formulários ao servidor. Trechos legados com `code` são exibidos como texto. O portal funciona como único serviço em execução.

Rode `pnpm --filter ./apps/web run test:documentation` para verificar navegação, busca, tabelas, OpenAPI, demonstrações e seu isolamento no Chromium. `pnpm --filter ./apps/web run test:documentation:build` inspeciona os arquivos do build de produto e verifica a rejeição de imports do portal, das referências e dos exemplos sintéticos. Ambos integram `pnpm validate:integration` e a validação completa. A distribuição interna e a execução de chamadas à API seguem a [H-02](human-actions.md#h-02). [ADR 0011](adr/0011-portal-local-de-documentacao.md)
