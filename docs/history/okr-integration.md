> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Integração do OKR de Compras — 08/10/2026

## Histórico e preservação

A integração parte de `main` em `cea3096af42891ef1d219a23270e2795c5f6ffee`
e inclui `feature/okr-compradores` em `1b308ded698628fda64343c590c20fc1f7ad7925`.
O ancestral comum é `dd05017efff99b0de335d8c0988336699bc510f4`.
Os quatro commits exclusivos da main são `4eed05f`, `5c32deb`, `ca28706` e `cea3096`.
O commit exclusivo do OKR é `1b308de`.

O PR #9 foi integrado como `452215c63f68df176100586db12efe1777a91e46`,
com pais `cea3096` e `1b308de`. Esse merge saiu da ancestralidade da main;
não existe revert na linha atual. O reflog local registra a volta a `cea3096`.
O novo merge preserva os dois pais, sem rebase, squash ou force push.

Os quatro arquivos alterados nas duas branches foram mesclados automaticamente:
`schema.prisma`, `permissions.json`, `app.module.ts` e `protectedRoutes.tsx`.
O resultado automático coincide com a árvore do merge anterior e com as alterações
que já estavam no índice local. O problema exigia validação semântica e de banco.

Identidade, IntegrationSession, login legado, IA-MNS, relatórios sem dados,
supressão de SMTP/notificações e a correção do scheduler permanecem preservados.
O OKR mantém modelos, responsabilidades, metas semanais/mensais, filtros,
consultas, indicadores, ABC e detalhamento de estoque/ruptura.

## Correções necessárias

- O DTO passa a usar `IsIn` para os períodos; `IsEnum` com array rejeitava
  WEEKLY e MONTHLY na ValidationPipe HTTP.
- A migration original inferia a coluna com apenas NULL como TEXT, causando
  `operator does not exist: integer = text`. A correção é somente `NULL::INTEGER`.
- A migration complementar `20261008230000_okr_permissions` cadastra as duas
  permissões e concede acesso aos usuários existentes previstos pelo módulo.
  Não reativa permissões desativadas nem amplia grants previamente cadastrados.
- Consultas internas de grants consideram `Permission.active`, como o guard atual.
- O agrupamento de permissões inclui `administrativo/okr-compradores`.
- A tela estabiliza os headers de autenticação usados no efeito React.

As restrições de negócio originais foram mantidas: consulta por usuários 2, 3 e 9,
edição pelos usuários 2 e 3; o administrador 0 consulta, mas não edita metas.
O comprador VR 8 corresponde ao usuário PDT 9 e agrega vendas VR 8 e 7.
Esses IDs não são intercambiáveis. A permissão de tela não substitui as
restrições por usuário, loja e mercadológico do módulo.

## Banco e pré-deploy

Nenhuma conexão existente foi alterada e nenhuma migration foi aplicada a banco
local compartilhado ou de produção durante a integração. Não foi realizado deploy.
Os testes usam PGlite, PostgreSQL isolado em memória, incluindo toda a cadeia de
migrations e SQL de vendas/estoque com dados de teste.

Todas as migrations da main permanecem byte a byte. A migration do OKR mantém
estrutura, FKs e índices, com a correção pontual de tipagem descrita acima.
Existe uma migration nova de permissões; o schema não exige alteração estrutural extra.

**Antes de qualquer deploy**, consultar o histórico `_prisma_migrations` do
ambiente autorizado e verificar se `20261001093000_okr_buyer_targets` foi tentada
ou aplicada com o checksum antigo. Não editar checksums, não usar reset/db push
e não aplicar correções de ledger automaticamente. Se houver registro da versão
anterior, o responsável deve reconciliar esse histórico e eventuais estruturas
parciais antes de executar migrate deploy. A versão original falha em PostgreSQL
normal; uma migration complementar posterior não pode corrigir uma falha que
interrompe a migration anterior, justificando a alteração pontual no arquivo original.

Validar manualmente o vínculo real dos usuários 2, 3, 9 e dos compradores 8/7,
os grants, as responsabilidades e os indicadores com amostras do VR.
Usuários criados após as migrations exigem configuração de permissões e
responsabilidades pelo administrador; não executar o seed completo em produção
apenas para habilitar a tela, pois o seed tem sincronização estrita de permissões.

## Validação reproduzível

Na raiz do projeto, em PowerShell:

```powershell
$env:NODE_OPTIONS = '--max-old-space-size=8192'
pnpm run build:api
pnpm run build:web
pnpm --filter "./apps/api" run test:okr
pnpm --filter "./apps/web" run test:okr
pnpm --filter "./apps/api" run test:integration-identity
pnpm --filter "./apps/web" run test:integration-identity
pnpm --filter "./apps/web" run test:ia-mns
pnpm --filter "./apps/web" run test:report-builder
pnpm --filter "./apps/web" run test:report-builder:browser
Push-Location apps/api
pnpm exec prisma validate
pnpm exec eslint "{src,apps,libs,test}/**/*.ts"
Pop-Location
```

O limite de memória evita a pressão de heap na compilação de tipos do monorepo;
não desativa TypeScript ou diagnósticos de testes.
O lint da API foi executado sem `--fix`, evitando mudanças em arquivos adjacentes.

Há falhas anteriores à integração: 12 testes de bootstrap com providers ausentes
nos pares controller/service de cost-centers, departments, cost-center-comparative,
expenses, snk-api e config/stores; e 21 erros globais de lint web.
Essas falhas foram reproduzidas na main original. Não foram ocultadas, removidas
ou marcadas como skip. Os testes específicos do OKR, identidade, IA-MNS e relatórios
passam; o relatório de execução distingue os resultados globais.

## Pedro — cenário A: sem alterações pendentes

Execute dentro do clone. Se `git status` mostrar alterações, use o cenário B.

```powershell
git status --short --branch
git fetch origin
git switch main
git merge --ff-only origin/main
git switch -c feature/pedro-proxima-funcionalidade
```

Se o fast-forward da main falhar por divergência, preserve essa main em vez de
descartar commits. Estando na main, use um nome de backup ainda não existente:

```powershell
git branch -m backup/main-pedro-20261008
git switch -c main --track origin/main
git switch -c feature/pedro-proxima-funcionalidade
```

Esse procedimento também contempla uma main local que ainda contém o merge #9
removido da main remota. Os commits ficam acessíveis no backup.

## Pedro — cenário B: alterações não commitadas

O commit WIP serve apenas como backup de trabalho. Revise o índice antes de
confirmá-lo e não inclua credenciais, `.env` ou arquivos sensíveis.
Arquivos ignorados permanecem no diretório, mas não entram nesse backup Git.

```powershell
git status --short --branch
git switch -c backup/pedro-wip-20261008
git add -A
git diff --cached
git commit -m "WIP: preserva trabalho antes da sincronizacao"
$pedroWip = git rev-parse HEAD
git fetch origin
git switch main
git merge --ff-only origin/main
```

Se houver divergência da main, aplique o procedimento de renomear/preservar
descrito no cenário A. Em seguida:

```powershell
git switch -c feature/pedro-proxima-funcionalidade
git cherry-pick $pedroWip
```

O WIP incorpora somente as alterações pendentes, não toda a branch antiga.
Em conflito, revise os arquivos, execute `git add -- <arquivos-resolvidos>` e
`git cherry-pick --continue`. Para desistir da aplicação, `git cherry-pick --abort`
mantém o backup WIP. Não exclua o backup antes de revisar e testar o resultado.

## Pedro — cenário C: novos commits locais após o último push do OKR

Com a árvore limpa, preserve a ponta local e continue em uma branch nova:

```powershell
git switch feature/okr-compradores
git branch backup/pedro-okr-commits-20261008
git fetch origin
git log --oneline origin/main..backup/pedro-okr-commits-20261008
git switch -c feature/pedro-continuacao-okr
git merge --no-ff origin/main
```

O merge preserva os novos commits e reconhece `1b308de` como ancestral já
incorporado; não duplica o commit original nem reescreve a branch compartilhada.
Em conflito, revise, adicione apenas os arquivos resolvidos e execute `git merge
--continue`. `git merge --abort` pode abandonar a tentativa iniciada com árvore
limpa; o backup continua acessível.

Atualize também a main, usando o procedimento do cenário A, e volte à continuação:

```powershell
git switch main
git merge --ff-only origin/main
git switch feature/pedro-continuacao-okr
git push -u origin feature/pedro-continuacao-okr
```

Se o fast-forward falhar, preserve/renomeie a main como explicado no cenário A.
Abra PR da nova branch; não reaplique todos os commits do OKR por cherry-pick.

## Dependências e próximas funcionalidades

Depois da sincronização, execute na branch em que irá trabalhar:

```powershell
pnpm install --frozen-lockfile
Push-Location apps/api
pnpm exec prisma generate
pnpm exec prisma validate
Pop-Location
pnpm run build
```

A instalação do workspace já gera o Prisma Client no postinstall da API. A execução explícita deixa essa etapa verificável.

Somente após verificar que DATABASE_URL aponta ao banco de desenvolvimento
autorizado, consulte `pnpm exec prisma migrate status` dentro de apps/api e aplique
`pnpm run db:migrate:api` na raiz. A geração do client não aplica migrations.
Considere a verificação de checksum acima antes dessa aplicação.

Para cada nova funcionalidade, partindo de uma árvore limpa:

```powershell
git fetch origin
git switch main
git merge --ff-only origin/main
git switch -c feature/nome-da-funcionalidade
git config pull.ff only
```

Teste antes de enviar, publique a feature e abra PR. Nunca reutilize a main
desatualizada nem faça push direto nela durante o desenvolvimento cotidiano.

## Governança recomendada

A main estava sem proteção e sem workflows versionados. A API de rulesets
retornou 403, informando exigência de plano GitHub Pro ou repositório público.
O proprietário deve avaliar plano/visibilidade antes de habilitar proteções.

Recomenda-se exigir PR, uma aprovação do responsável autorizado, descarte de
aprovações após novos commits, resolução das conversas e checks obrigatórios de
build API/web, Prisma, OKR, identidade/IA-MNS e relatórios. Bloquear force push,
exclusão e push direto da main, inclusive bypass de administradores quando possível.
Definir CODEOWNERS e exigir aprovação do proprietário de código, restringindo
os responsáveis por schema, migrations, autenticação e autorização.
Revisores sugeridos sem proteção obrigatória não impedem outro colaborador de
integrar PRs. Manter deploy em etapa separada e autorizada.
