# POC Report Builder

Prova de conceito de um construtor visual de relatórios inspirado no fluxo de iReport/JasperReports, implementado com NestJS e React.

A aplicação permite cadastrar conexões PostgreSQL, escrever SQL parametrizada, detectar campos, configurar variáveis, montar o relatório visualmente, gerar preview com dados reais e exportar PDF.

## O que vem pronto

O projeto inclui dois bancos PostgreSQL independentes:

- `metadata-db`: armazena conexões, relatórios, versões e execuções da POC.
- `sample-db`: contém 3 lojas, 20 produtos e 180 vendas distribuídas entre janeiro e fevereiro de 2026.

O seed da aplicação cria:

- conexão `Sample DB - Vendas`, usando o usuário read-only `report_reader`;
- relatório `Relatório de Vendas por Produto`;
- parâmetros `data_inicio`, `data_fim` e `id_loja`;
- campos detectados e formatados;
- variáveis `total_quantidade`, `total_valor` e `media_valor`;
- layout com título, período, data de geração, cabeçalhos, detalhe, totalizadores e número de página.

## Stack

- Monorepo com pnpm workspaces.
- API: NestJS, TypeScript, Prisma, `pg` e Puppeteer.
- Web: React, Vite, TypeScript, React Router, TanStack Query e TailwindCSS.
- Editor SQL: Monaco Editor.
- Designer: `react-rnd`.
- Tipos compartilhados: `packages/shared`.
- Bancos: PostgreSQL 16 via Docker Compose.

## Funcionalidades suportadas

- **Conexões PostgreSQL:** cadastro, edição, exclusão e teste, com senha mascarada nas respostas.
- **SQL parametrizada:** editor Monaco, validação read-only, binds nomeados `:parametro`, descoberta de fields e amostra de dados.
- **Parameters:** text, integer, decimal, boolean, date, datetime, time, uuid, select e multiSelect, com valores padrão, valores de teste, opções estáticas ou SQL read-only.
- **Fields:** nome e tipo PostgreSQL detectados, label, visibilidade e formatos number, decimal, money, percent, date, datetime e time.
- **Variables:** count, sum, avg, min e max, com reset por relatório ou grupo.
- **Bands:** Title, Page Header, Column Header, Detail, Column Footer, Page Footer, Summary e Bands de grupos; altura, visibilidade, fundo e `Print When Expression` são persistidos.
- **Groups:** múltiplos grupos ordenados, Group Header/Footer e variáveis com reset por grupo.
- **Designer visual:** drag, resize, grid, snap, guias, zoom, camadas, seleção múltipla, alinhamento, copiar/colar, undo/redo e grupos lógicos de componentes.
- **Report Inspector:** árvore de Page, Parameters, Fields, Variables, Bands, componentes e Groups, com seleção e ações contextuais.
- **Report Query:** edição da SQL no Designer, inserção de parameters, validação, descoberta de fields e amostra.
- **Componentes:** Static Text, Rich Text sanitizado, Field Text, Parameter Text, Variable Text, Page Number, Date/Time, Image, Line, Rectangle, Table e List. Barcode, Chart e Subreport têm representação visual explicitamente limitada.
- **Propriedades de texto:** fonte, tamanho, negrito, itálico, sublinhado, riscado, cor, alinhamento, padding, line height, letter spacing, overflow, borda, fundo, formato e `blankWhenNull`.
- **Propriedades de layout:** posição, tamanho, z-index, visibilidade, bloqueio, modo transparente/opaco, bordas, posição relativa ao topo/rodapé e stretch relativo à altura da Band.
- **Print When Expression:** condições seguras com `$F`, `$P`, `$V`, comparações, operadores booleanos e parênteses, sem `eval` ou JavaScript arbitrário.
- **Página:** A3, A4, A5, Letter, Legal e tamanho personalizado, em retrato ou paisagem, com margens configuráveis.
- **Preview e PDF:** mesma engine HTML, dados reais, paginação simplificada, estilos, Bands, Groups, expressões e exportação via Puppeteer.

## Pré-requisitos

- Node.js 20 ou superior.
- pnpm 9.
- Docker com Docker Compose.

## Como rodar

1. Instale as dependências:

```bash
pnpm install
```

2. Crie o arquivo de ambiente da API:

PowerShell:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
```

Linux/macOS:

```bash
cp apps/api/.env.example apps/api/.env
```

3. Suba os dois bancos:

```bash
docker compose up -d
```

4. Aplique as migrations e execute o seed:

```bash
pnpm setup
```

O mesmo processo pode ser executado separadamente:

```bash
pnpm prisma:migrate
pnpm seed
```

5. Inicie API e web:

```bash
pnpm dev
```

## Como acessar

- Aplicação: [http://localhost:5173](http://localhost:5173)
- API: [http://localhost:3000/api](http://localhost:3000/api)
- Health check: [http://localhost:3000/api/health](http://localhost:3000/api/health)
- PostgreSQL de metadados: `localhost:55432`
- PostgreSQL de exemplo: `localhost:55433`

Depois do seed, abra **Relatórios** e selecione **Relatório de Vendas por Produto**.

Valores iniciais do preview:

- Data inicial: `2026-01-01`
- Data final: `2026-01-31`
- Loja: qualquer opção carregada pelo formulário, com `Loja Centro` como valor inicial

## Fluxo de uso

### Testar uma conexão

1. Abra **Conexões**.
2. Localize `Sample DB - Vendas`.
3. Clique em editar.
4. Use **Testar conexão**.

A senha salva nunca é exibida pelo backend. Para testar uma senha diferente antes de salvar, preencha novamente o campo de senha.

### Editar SQL e detectar campos

1. Abra **Relatórios**.
2. Edite o relatório de exemplo.
3. Na aba **SQL**, altere a consulta no Monaco Editor.
4. Use **Validar SQL** para checar sintaxe e parâmetros.
5. Use **Detectar campos** para atualizar nomes e tipos PostgreSQL.
6. Use **Executar amostra** para visualizar até 50 linhas no editor.

Parâmetros SQL usam o formato:

```sql
WHERE v.data_venda BETWEEN :data_inicio::date AND :data_fim::date
  AND v.loja_id = :id_loja::int
```

Os valores são enviados ao PostgreSQL como binds `$1`, `$2`, etc.; eles não são concatenados na SQL.

### Expressões do relatório

O designer e o renderer usam estas expressões:

```txt
$F{produto}          campo da linha atual
$P{data_inicio}      parâmetro informado no preview
$V{total_valor}      variável calculada
$PAGE_NUMBER         página atual
$TOTAL_PAGES         total de páginas
```

Exemplos:

- nome do produto: `$F{produto}`;
- período inicial: `$P{data_inicio}`;
- soma geral: `$V{total_valor}`;
- rodapé: `Página $PAGE_NUMBER de $TOTAL_PAGES`.

### Usar o designer

1. Na listagem de relatórios, clique em **Designer**.
2. Arraste componentes da paleta para uma Band.
3. Selecione um componente para editar posição, tamanho, conteúdo e estilo.
4. Use a aba **Report Inspector** para ocultar, remover ou restaurar Bands opcionais.
5. Crie e ordene grupos pelo nó **Groups** do Inspector; cada grupo adiciona Group Header e Group Footer Bands.
6. Configure A3, A4, A5, Letter, Legal ou dimensões personalizadas nas propriedades da página.
7. Use grid, snap, guias, alinhamento, camadas, copiar/colar e undo/redo.
8. Clique em **Salvar** antes de sair.

Bands disponíveis:

- `title`: uma vez no início;
- `pageHeader`: topo de cada página;
- `columnHeader`: antes dos detalhes;
- `detail`: uma vez por linha;
- `columnFooter`: depois dos detalhes;
- `pageFooter`: rodapé de cada página;
- `summary`: uma vez no final;
- Group Header e Group Footer Bands para cada grupo configurado.

A `detail` é obrigatória. As demais Bands padrão podem ser ocultadas sem perder componentes ou removidas mediante confirmação.

### Gerar preview

1. Abra **Preview** no relatório.
2. Informe período e loja.
3. Clique em **Gerar preview**.

O formulário é criado a partir dos parâmetros salvos. Opções de loja são carregadas por uma SQL read-only no mesmo `sample-db`. O HTML é exibido em um iframe com `sandbox`.

### Exportar PDF

Na tela de preview, mantenha os parâmetros desejados e clique em **Exportar PDF**.

O backend reutiliza a mesma engine do preview e gera o PDF com o tamanho configurado no Designer, respeitando orientação, margens, cores e paginação.

## Scripts úteis

| Comando | Descrição |
| --- | --- |
| `pnpm dev` | Inicia API e web em modo desenvolvimento |
| `pnpm setup` | Aplica migrations e executa o seed |
| `pnpm prisma:migrate` | Aplica migrations e gera o Prisma Client |
| `pnpm seed` | Recria/atualiza a conexão e o relatório de exemplo |
| `pnpm lint` | Verifica padrões e problemas estáticos em TypeScript/React |
| `pnpm test` | Executa testes unitários da API |
| `pnpm typecheck` | Verifica os tipos do monorepo |
| `pnpm build` | Gera builds de produção |

O seed é idempotente: usa UUIDs fixos e `upsert`. Executá-lo novamente restaura a versão 1 do relatório de exemplo sem criar duplicatas.

Os scripts em `docker/sample-db/init` são executados pelo PostgreSQL apenas quando o volume do `sample-db` é criado. Para recriar todos os dados locais do zero:

```bash
docker compose down -v
docker compose up -d
pnpm setup
```

Esse comando remove os volumes locais, incluindo todos os metadados e relatórios criados manualmente.

## Configuração

Variáveis relevantes em `apps/api/.env`:

```env
DATABASE_URL="postgresql://poc:poc@localhost:55432/poc_report_builder?schema=public"
SQL_STATEMENT_TIMEOUT_MS=30000
PG_CONNECTION_TIMEOUT_MS=10000
PDF_MAX_ROWS=10000
PDF_RENDER_TIMEOUT_MS=60000
PUPPETEER_DISABLE_SANDBOX=false
SAMPLE_DB_HOST="127.0.0.1"
SAMPLE_DB_PORT=55433
SAMPLE_DB_READER_PASSWORD="report_reader"
```

Use `SAMPLE_DB_HOST=sample-db` se futuramente a API também for executada dentro do mesmo Docker Compose.

## Avisos de segurança

Esta aplicação é uma POC sem autenticação, autorização ou isolamento por usuário. Não a exponha diretamente na internet e não use credenciais de produção.

- Use sempre um usuário PostgreSQL read-only, como o `report_reader` do exemplo.
- SQL dinâmica é limitada a uma instrução `SELECT`/`WITH`, usa binds, timeout e transação `READ ONLY`.
- A validação é lexical, não um parser PostgreSQL completo. Permissões restritas no banco continuam sendo a proteção principal.
- Senhas externas ainda são armazenadas em texto puro. O acesso está encapsulado em `ConnectionSecretService`, preparado para futura integração com KMS/Vault.
- O modo SSL atual não implementa `verify-full` com CA configurável.
- Rich Text é sanitizado, valores do banco são escapados e scripts/eventos inline são bloqueados.
- Imagens aceitam apenas HTTP, HTTPS ou `data:image` base64; protocolos como `javascript:` e `file://` são bloqueados. Falhas de carregamento não interrompem o PDF. URLs externas ainda precisam de allowlist e proteção contra SSRF em produção, pois são carregadas pelo Chromium durante a exportação.
- O Chromium usa sandbox por padrão e bloqueia `file://`; não habilite `PUPPETEER_DISABLE_SANDBOX` fora de ambiente isolado.

Limites:

- sample: 500 linhas;
- preview: 5000 linhas;
- PDF: 10000 linhas, reduzível por `PDF_MAX_ROWS`;
- opções de parâmetros: 500 linhas;
- SQL: timeout padrão de 30 segundos.

## Limitações conhecidas

- Paginação simplificada baseada na altura fixa das bandas.
- `splitType` suporta somente `Stretch`; `Prevent` e `Immediate` permanecem desabilitados no Designer.
- `stretchType` suporta `No Stretch` e `Relative to Band Height`; `Relative to Tallest Object` permanece desabilitado.
- `positionType` suporta posições fixas relativas ao topo e ao rodapé; `Float` permanece desabilitado.
- `evaluationTime` suporta `Now` e `Report`; Page, Column e Group permanecem desabilitados.
- `removeLineWhenBlank` oculta o componente vazio, mas não reposiciona outros componentes no layout absoluto.
- Tabelas não possuem paginação interna nem `repeatHeaderOnPage`; a opção permanece desabilitada.
- Sem autenticação.
- Sem criptografia real da senha.
- Sem envio de e-mail.
- Sem agendamento.
- Subreports, gráficos e códigos de barras possuem apenas representação visual, sem engine real.
- Sem designer 100% equivalente ao Jasper/iReport.
- Geração de PDF síncrona, sem fila ou workers isolados.

## Próximos passos sugeridos

1. Adicionar autenticação, autorização e ownership de conexões/relatórios.
2. Criptografar credenciais com KMS/Vault e rotação de chaves.
3. Implementar SSL `verify-full` para bancos externos.
4. Trocar a análise lexical por parser SQL PostgreSQL com política de funções.
5. Adicionar fluxo de publicação, novas versões e rollback.
6. Mover PDF para fila com cotas, timeout global e workers isolados.
7. Implementar subreports, gráficos e códigos de barras reais.
8. Expandir testes end-to-end do designer, preview e exportação.
