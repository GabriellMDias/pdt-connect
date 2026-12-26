# Validação local e CI

`pnpm validate` é a entrada de validação do repositório. Os perfis de [scripts/validation/profiles.cjs](../scripts/validation/profiles.cjs) reusam os checks existentes. A [CI](../.github/workflows/ci.yml) apenas instala o workspace e executa esses perfis. Comandos e fixtures são os mesmos no desenvolvimento e no runner.

Após `pnpm install --frozen-lockfile`, use a versão de ferramenta fixada em `.node-version` (24.13.0 nesta revisão). Isso não altera o Node 20 da imagem de produção. O pnpm continua fixado pelo `packageManager` da raiz.

O runner usa limite de heap de 4 GiB nos processos de validação, igual ao build já configurado no Dockerfile. Um limite explícito em `NODE_OPTIONS` é preservado. A prova Linux com Node 20 reproduziu falta de heap no limite padrão de aproximadamente 2 GiB; o orçamento comum evita que CI e build de produção validem sob limites diferentes. Não é uma alteração do heap do processo de produção.

| Comando | Cobertura |
| --- | --- |
| `pnpm validate` | Todos os perfis abaixo, exceto a compatibilidade separada com Node 20; falha no primeiro check que falhar |
| `pnpm validate:foundation` | Freshness de documentação, verificadores e política da CI |
| `pnpm validate:api` | Build, lint sem `--fix`, testes unitários e generator Prisma |
| `pnpm validate:web` | Lint, build, tipos dos exemplos UI e testes locais de dados, permissões, parâmetros, dispositivos, Display, Fluxo de Caixa Real, relatórios e dashboards |
| `pnpm validate:mobile` | Typecheck, lint, testes do app (incluindo [integridade de APK](testing.md#releases-android-do-mobile)) e dos scripts Android |
| `pnpm validate:display` | Typecheck, 106 testes existentes, quatro cenários de continuidade com arquivos e SQLite em disco e testes dos scripts de release |
| `pnpm validate:integration` | OpenAPI/HTTP, sondas de saúde, concorrência/recuperação Mobile, restauração de backup, paridade e upgrade do PostgreSQL da API, jornadas do Dicionário, do fechamento mensal, do Fluxo de Caixa Real, do [rateio manual](testing.md#tipos-de-rateio-e-efeitos-entre-bancos), das [permissões](testing.md#recuperação-das-permissões-na-web) e dos [parâmetros](testing.md#edição-de-parâmetros-na-web), exemplos UI, navegação do portal, isolamento do build de produto e regressões de navegador de rateio, armazenamento, backup e relatórios |
| `pnpm validate:node20-build` | Builds API/Web executados sob Node 20, compatível com o runtime de implantação |

Os totais crescem com os cenários. A [suíte PostgreSQL obrigatória](testing.md#transmissão-mobile-e-estoque) inclui os 21 testes antes ignorados e o reenvio da outbox entre Mobile e API. Avisos de lint permanecem identificados nas evidências. Um aviso não é erro de lint; os perfis falham diante de qualquer erro. Não há baseline que libere novos erros nem `continue-on-error`.

O perfil da API executa as duas partes da suíte Jest em série, cada uma em um processo próprio. A seleção por `--shard` divide a suíte completa e limita o acúmulo de memória observado na execução remota em processo único. [Execução com falha de heap](https://github.com/GabriellMDias/pdt-connect/actions/runs/46542701108)

## GitHub Actions

A CI dispara em PRs para `main`, pushes em `main`, execução manual e merge queue. Os cinco perfis sem infraestrutura são uma matriz de jobs independentes; integração e compatibilidade Node 20 têm jobs próprios. `fail-fast: false` permite coletar resultados dos outros perfis em caso de falha. O gate final exige sucesso de todas as capacidades primárias e rejeita falha, cancelamento, ausência ou skip nesses jobs.

As Actions externas usam SHAs completos verificados nos repositórios oficiais. O token tem somente `contents: read`; checkout não persiste credenciais. A instalação usa lockfile congelado e o cache guarda o store pnpm, sem cache de `node_modules`. PRs executam sem segredos de produção e não usam `pull_request_target`. Os workflows não têm publicação, assinatura, deploy, merge ou acesso a ambientes existentes.

A integração usa Docker e as [fixtures descartáveis](testing.md). No Ubuntu 24.04, usa o Chrome já instalado no runner, selecionado por `PUPPETEER_EXECUTABLE_PATH`, mantendo seu sandbox. O download automático de outro Chromium é desabilitado na instalação. Isso evita a restrição de namespaces que o AppArmor pode aplicar ao Chrome for Testing baixado pelo Puppeteer. [Puppeteer: AppArmor](https://pptr.dev/troubleshooting#issues-with-apparmor-on-ubuntu)

O checkout da integração busca o histórico Git para o [ensaio de upgrade da API](database/README.md#evolução-do-postgresql-da-api), que lê o SQL no commit publicado fixado no teste.

A seleção do browser é preparação do ambiente, não uma implementação paralela de testes no YAML. Os testes continuam usando Puppeteer e os componentes existentes. Não foi introduzido outro framework. O teste de Mobile mantém o glob entre aspas para o runner descobrir todos os níveis em Windows e Linux, sem expansão parcial pelo shell.

## Revisão de dependências e política do mantenedor

O job `dependency-review` é opt-in. Em PRs, executa quando a variável de repositório `DEPENDENCY_REVIEW_ENABLED` está em `true`. Vulnerabilidades introduzidas de severidade alta ou crítica, falha e skip inesperado bloqueiam o gate. Quando o recurso está desabilitado, o gate permite o skip explícito.

Em 2026-11-30, a variável foi habilitada no GitHub e o Dependabot passou a abrir PRs de correção de segurança. O repositório também ativou a varredura de segredos e a proteção de push. Merge automático está desativado. [Dependency review](https://github.com/actions/dependency-review-action) · [Dependabot](https://github.com/GabriellMDias/pdt-connect/security/dependabot)

Na transição de npm para pnpm, as correções do Expo para `node-forge` 1.4.4 e `undici` 6.29.1 foram aplicadas à resolução compartilhada de Mobile e Display. Remova os overrides quando as dependências de origem já resolverem versões corrigidas. A proposta de `minimatch` 9.0.9 já estava representada no lockfile pnpm. Os avisos de `minimatch` que afetam outras versões ou faixas seguem na auditoria. [PR #14](https://github.com/GabriellMDias/pdt-connect/pull/14) · [PR #16](https://github.com/GabriellMDias/pdt-connect/pull/16) · [PR #19](https://github.com/GabriellMDias/pdt-connect/pull/19)

Os PRs npm #15 e #17 têm o mesmo diff. A substituição no pnpm alinha a CLI, `@prisma/client` e `@prisma/adapter-pg` em 7.10.1. A nova resolução remove `hono` e `@hono/node-server`, antes trazidos pela CLI. A validação cobre geração de cliente, upgrade descartável de PostgreSQL e build com Node 20. [Prisma 7.10.1](https://github.com/prisma/orm/releases/tag/7.10.1) · [PR #15](https://github.com/GabriellMDias/pdt-connect/pull/15) · [PR #17](https://github.com/GabriellMDias/pdt-connect/pull/17)

Para o PR #13, API e Web usam Puppeteer 24.43.1, compatível com Node 20. A versão deixa de depender diretamente de `basic-ftp` no instalador de browsers. O cliente FTP do resolvedor de proxy recebe a correção por um override restrito a `get-uri` 6.0.5. [Puppeteer 24.43.1](https://github.com/puppeteer/puppeteer/releases/tag/puppeteer-v24.43.1) · [PR #13](https://github.com/GabriellMDias/pdt-connect/pull/13)

O patch pnpm do instalador 2.13.2 adapta a correção oficial que remove `extract-zip`. O Chrome for Testing usa `tar.exe` no Windows e `unzip` no Linux e no macOS. O Dockerfile da API instala `unzip` e copia o patch antes da instalação congelada. Ao remover o patch, verifique a instalação do Chrome em cache vazio e gere um PDF com o browser instalado. [Correção do Puppeteer](https://github.com/puppeteer/puppeteer/pull/14960)

A geração de PDF e as fixtures Web usam Chrome pelo Chrome DevTools Protocol (CDP). O patch de `puppeteer-core` 24.43.1 remove a ponte WebDriver BiDi sobre CDP, que nenhum desses fluxos usa. Isso retira `chromium-bidi` e seu Zod do grafo da API e da Web. Ao substituir o patch, confira o lockfile, os bundles publicados do instalador e do browser e os testes de PDF e navegador em Node 20. [Protocolos do Puppeteer](https://pptr.dev/guides/webdriver-bidi) · [Aviso do Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

Para o PR #18, o Jest vai para 30.5.2, a CLI do Nest permanece na série 11 e `gaxios` 7.3.1 elimina o caminho via `rimraf` 5. O lockfile aplica `glob` 13.0.7 aos consumidores da série 13 e aos caminhos de cobertura Jest e de configuração Android TV. Os consumidores legados de `glob` 7 mantêm a resolução anterior. Revise os overrides quando os respectivos pacotes de origem incorporarem as correções. [Aviso do glob](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [PR #18](https://github.com/GabriellMDias/pdt-connect/pull/18)

A Web usa jsPDF 4.2.1 e AutoTable 5.0.9 para corrigir os avisos da revisão de dependências. O teste de componentes aciona a exportação pela tabela e verifica o PDF gerado com dados sintéticos na ordem exibida. A atualização do React Router proposta no PR #20 foi reproduzida no lockfile pnpm. [jsPDF 4.2.1](https://github.com/parallax/jsPDF/releases/tag/v4.2.1) · [PR #20](https://github.com/GabriellMDias/pdt-connect/pull/20)

A exportação Excel da Web usa SheetJS 0.20.3 pelo tarball oficial com integridade fixada no lockfile. `pnpm test:components` aciona a exportação no Chrome e abre o arquivo gerado para verificar a aba, o cabeçalho e a ordem das linhas. [Distribuição do SheetJS](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/) · [Avisos do GitHub](https://github.com/advisories?query=ecosystem%3Anpm+affects%3Axlsx)

Na API, o override do ExcelJS 4.4.0 fixa `tmp` 0.2.7, que corrige os dois avisos de arquivos temporários na série 0.2. Os testes de exportação do Dashboard exercitam a escrita e a leitura de planilhas em fluxo. [Aviso de 0.2.5](https://github.com/advisories/GHSA-ph9p-34f9-6g65) · [Aviso de 0.2.6](https://github.com/advisories/GHSA-7c78-jf6q-g5cm)

A CLI do Nest usa o editor Inquirer 4.2.23, já presente no workspace, para retirar a segunda cópia de `tmp`. O Prisma resolve Effect 3.22.1 e a CLI Expo dos dois apps resolve `compression` 1.8.2. [Aviso do Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw) · [Aviso do compression](https://github.com/advisories/GHSA-vc2v-76pw-4v95)

O React Navigation usa `query-string` 7.1.3 para ler e escrever URLs. O patch preserva a interface dessa versão e usa a exportação padrão do decodificador corrigido, publicado como módulo ES. Ao atualizar essa cadeia, confira a leitura e a escrita de parâmetros de navegação no bundle Android do Mobile. [Aviso do decode-uri-component](https://github.com/advisories/GHSA-qr28-fpjm-wq7f)

O lockfile também aplica as correções críticas de `proxy-addr` 2.0.8, `shell-quote` 1.11.0 e `cross-spawn` 7.1.2. Os overrides limitam a mudança às versões afetadas que estavam resolvidas no workspace. [proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) · [shell-quote](https://github.com/advisories/GHSA-pqg4-j6r4-53mv) · [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

A revisão de dependências também detectou `form-data` 4.0.5. O workspace resolve 4.0.6 para aplicar a correção dos nomes de campos e arquivos em multipart. [form-data](https://github.com/advisories/GHSA-hmw2-7cc7-3qxx)

A API e o PDT Mobile usam Axios 1.21.1 para corrigir os avisos das resoluções anteriores. A integração `@nestjs/axios` usa a mesma versão resolvida pela API. [Axios 1.21.1](https://github.com/axios/axios/releases/tag/v1.21.1)

Os pacotes Metro resolvidos em 0.83.3 são alinhados em 0.83.8 para retirar `image-size` da cadeia usada por Expo e React Native. Ao mudar ou remover esses overrides, valide o bundle Android dos dois apps com `pnpm --filter <app> exec expo export --platform android`, além dos perfis Mobile e Display. [Metro 0.83.8](https://github.com/react/metro/releases/tag/v0.83.8)

O Swagger resolve `js-yaml` 4.3.2, a mesma versão corrigida usada por outras ferramentas do workspace. Ao atualizar essa resolução, confira os contratos OpenAPI e compare as exportações JSON e YAML do Swagger. [Aviso do js-yaml](https://github.com/advisories/GHSA-2883-xcg3-v3hh)

A cadeia HTTP da API usa `body-parser` 2.4.0, Multer 2.5.0 e `path-to-regexp` 8.4.2. O adaptador Express do Nest 11.2.9 reconhece os códigos de erro do Multer 2.5.0 e preserva o status 400 para campos de upload inesperados. Valide rotas, corpos JSON e uploads com os contratos HTTP e o teste de armazenamento. [body-parser](https://github.com/advisories/GHSA-27r3-jxmh-p828) · [Multer](https://github.com/expressjs/multer/releases/tag/v2.5.0) · [path-to-regexp](https://github.com/advisories/GHSA-j3q9-mxjg-w52f)

O cache do ESLint resolve `flatted` 3.4.2 por meio de `flat-cache` 4.0.1. [Avisos do flatted](https://github.com/WebReflection/flatted/security/advisories)

O workspace resolve `jws` 3.2.3 e 4.0.1 nas cadeias do JWT e das Google APIs. As resoluções de `validator` e Lodash usam 13.15.22 e 4.18.1, respectivamente. A validação abrange autenticação, DTOs, contratos HTTP e consumidores Web do Lodash. [jws](https://github.com/advisories/GHSA-869p-cjfg-cm3x) · [validator](https://github.com/advisories/GHSA-vghf-hv5q-vc2g) · [Lodash](https://github.com/advisories/GHSA-r5fr-rjxr-66jc)

Os schematics da CLI do Nest resolvem `picomatch` 4.0.7, versão corrigida já usada no workspace. [Aviso do picomatch](https://github.com/advisories/GHSA-c2c7-rcm5-vvqj)

A API usa Nodemailer 10.6.2 para corrigir os avisos da série 9. A série 10 requer Node 20 ou superior. Valide o envio com uma fixture SMTP em loopback e os testes de agendamento e execução de relatórios. [Changelog do Nodemailer](https://github.com/nodemailer/nodemailer/blob/master/CHANGELOG.md)

A Web usa Vite 7.3.8 e Rollup 4.59.0. Web e Expo resolvem PostCSS 8.5.28 e `source-map-js` 1.2.2. Ao alterar essa cadeia, verifique os builds Web e os bundles Android dos dois apps Expo. [Avisos do Vite](https://github.com/vitejs/vite/security/advisories) · [PostCSS](https://github.com/advisories/GHSA-r28c-9q8g-f849)

Os overrides de glob mantêm as séries dos consumidores e corrigem `minimatch` 5.1.8 e `brace-expansion` 1.1.20, 2.1.6 e 5.0.11. Valide a geração da CLI e os arquivos de backup ao alterar essas resoluções. [Avisos do minimatch](https://github.com/isaacs/minimatch/security/advisories) · [Aviso do brace-expansion](https://github.com/advisories/GHSA-qhr7-859c-m2p7)

A [regra da `main`](https://github.com/GabriellMDias/pdt-connect/rules/28439777) exige o check `PDT required gate` do GitHub Actions com a branch atualizada e bloqueia exclusão e force push. Ao mudar o nome do job ou a origem do check, confira a regra e valide o novo check em PR antes da troca. A [H-01](human-actions.md#h-01) registra as execuções verificadas.

## Limites e manutenção

- Os perfis não usam `.env` para escolher bancos de teste; testes persistentes criam suas próprias instâncias. Aplicar migrations manualmente ou publicar releases segue os procedimentos operacionais próprios.
- Builds de APK, assinatura, instalação sobre versões existentes, aparelhos e deploy não são cobertos por um typecheck ou pelos testes dos scripts Android. Continuam etapas de homologação.
- A prova Linux/Node 20 e os comandos locais não substituem uma execução dos workflows no GitHub. A evidência distingue essas camadas.
- Ao acrescentar um check, altere o perfil canônico e valide o comando local. A política compara a matriz aos perfis e verifica Actions imutáveis, credenciais efêmeras e comportamento do gate. Rode também actionlint ao editar workflows.
- Não relaxe regras de lint ou exclua testes para obter uma CI verde. Revise falhas de base e registre a correção e os cenários preservados.

Referências de configuração: [checkout](https://github.com/actions/checkout), [setup-node](https://github.com/actions/setup-node), [pnpm/action-setup](https://github.com/pnpm/action-setup). A estratégia adapta o [ADR 0011 do Orion](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/adr/0011-establish-continuous-integration-dependency-automation-and-supply-chain-security-strategy.md) aos quatro apps existentes.
