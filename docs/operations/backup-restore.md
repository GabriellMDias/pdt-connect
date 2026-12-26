# Backup e restauração do PDT Connect

Implementação em 20/10/2026. O job existente `backupDatabaseToGoogleDrive` passa a
produzir backups completos criptografados no Google Drive. Antes de implantar,
configure a chave e resgate as mídias do container antigo conforme este guia.
Nenhum acesso ao servidor de produção ou ao Drive foi realizado durante o desenvolvimento.

## Armazenamento central

`PDT_STORAGE_PATH` reúne os arquivos em uma raiz única com subpastas `sped`,
`display-media`, `product-images`, `uploads` e `backups`. O Compose usa
`/var/lib/pdt-connect`. Sem essa variável, os caminhos legados abaixo continuam
ativos para permitir uma migração controlada. Consulte o
[guia de armazenamento](storage.md) antes de ativá-la.

## O que entra no Google Drive

Cada execução publica um pacote independente `.pdtbackup`:

| Conteúdo | Origem | Recuperação |
| --- | --- | --- |
| Banco principal, schema, dados e sequências | `DATABASE_URL`, via `pg_dump -F c -b` | Banco novo, com `pg_restore` |
| SPEDs originais | `SPED_STORAGE_PATH`, padrão `storage/sped` | Preserva nomes e caminhos relativos |
| Imagens e vídeos do Display | `DISPLAY_MEDIA_STORAGE_PATH`, padrão `storage/pdt-display-media` | Preserva as chaves das mídias e demais arquivos permanentes da raiz |
| Imagens de produtos | `PRODUCT_IMAGE_STORAGE_PATH`, padrão `<raiz de mídias>/product-images` | Inclui o cache para continuidade sem depender de novo download |
| APKs Mobile e Display | `<cwd>/uploads/{mobile-updates,display-updates}/android` | Todas as releases, inclusive rascunhos |
| Outros uploads e arquivos órfãos | `<cwd>/uploads`, fora das exclusões | Preserva arquivos permanentes não classificados |
| Configuração efetiva da aplicação | Lista controlada de variáveis do processo | JSON protegido dentro do pacote; requer revisão no destino |
| Arquivos adicionais do servidor | `BACKUP_ADDITIONAL_FILES`, configuração explícita | Arquivos protegidos, para revisão e aplicação manual |

Os caminhos relativos são resolvidos a partir do **diretório de execução da API**,
normalmente `apps/api`, e não da raiz do repositório. Raízes personalizadas são
respeitadas. O cache de produtos não é duplicado quando estiver sob a raiz de mídias.

Exclusões automáticas: dumps/gerações sob `uploads/backups`, APKs temporários sob
`{mobile-updates,display-updates}/tmp`, área `incoming` de mídias e arquivos
`.hash.uuid.tmp` do cache de produtos. Arquivos permanentes desconhecidos nos
namespaces de uploads continuam incluídos. Não há exclusão global por extensão.

Código versionado, dependências, builds reproduzíveis, caches em memória e
exportações temporárias não precisam de cópia. Dados ainda não sincronizados nos
celulares/TVs não fazem parte do backup do servidor.

O pacote inclui somente o banco de `DATABASE_URL`. ERP/Sankhya, outros bancos e
schemas na conexão `PG_DATABASE_*` precisam de backup próprio e autorizado. Se
objetos da aplicação forem mantidos nesses bancos, sua recuperação precisa ser
planejada separadamente. Não copiar o ERP inteiro por consequência desta configuração.
Roles globais, grants, extensões, DNS, firewall e serviços do sistema também exigem
recomposição no destino. Arquivos de proxy/TLS e assinatura Android podem ser
incluídos explicitamente, mas não são descobertos nem lidos automaticamente.

No VRMaster, os recibos de rateio da [importação Sankhya](../api/cost-center-imports.md#preparação-e-compatibilidade)
e da [criação manual](../api/cost-center-types.md#preparação-e-compatibilidade)
precisam ser restaurados no mesmo ponto dos respectivos tipos e itens. Se o PDT e
o ERP voltarem a pontos diferentes, confira os vínculos antes de reativar a
sincronização pela Web ou pelo job. Recriar as tabelas vazias não recupera os recibos.
Confira também as [pendências de aviso](../api/cost-center-types.md#recuperação-do-aviso)
no PDT junto com os recibos manuais. Restaurar um ponto anterior à gravação da caixa
pode reabrir uma pendência mesmo que o e-mail já tenha sido enviado.

## Chave e identidade da instalação

Gere uma chave **fora do repositório**; o comando não exibe o conteúdo e não sobrescreve
arquivos existentes. Exemplos para executar a partir da raiz do monorepo:

```powershell
pnpm --filter "./apps/api" run backup:key --key-file C:\PDT\secrets\pdt-backup.key
```

```bash
pnpm --filter "./apps/api" run backup:key --key-file /srv/pdt-secrets/pdt-backup.key
```

Configure no ambiente do servidor, sem commitar os valores reais:

```dotenv
BACKUP_INSTALLATION_ID=pdt-connect-producao
BACKUP_ENCRYPTION_KEY_FILE=/srv/pdt-secrets/pdt-backup.key
BACKUP_RETENTION_COUNT=5
BACKUP_MAX_AGE_HOURS=36
BACKUP_WORK_PATH=uploads/backups/full
BACKUP_MAX_BYTES=1099511627776
BACKUP_ADDITIONAL_FILES={}
```

`BACKUP_WORK_PATH` só define o preparo no modo legado. Com `PDT_STORAGE_PATH`,
o preparo fica em `<raiz>/backups/full`.

`BACKUP_INSTALLATION_ID` precisa de 3 a 64 letras, números, `_` ou `-`, e deve ser
preservado na mudança de servidor. Instalações distintas devem usar IDs distintos.
A chave contém 32 bytes em hexadecimal. Guarde uma cópia em custódia independente:
**ela não entra no pacote nem é enviada automaticamente ao Drive**. Sem a chave,
o pacote não pode ser aberto. Preservar chaves antigas se houver rotação.

O job reprova se a identidade/chave não estiverem configuradas. Não existe fallback
silencioso para backup incompleto ou sem criptografia. O agendamento existente é
preservado; o padrão de uma instalação nova continua 02:00, `America/Sao_Paulo`.

A configuração capturada inclui `DATABASE_URL`, `JWT_SECRET`, segredos e variáveis
Mobile/Display, conexões `PG_*`, relatórios, integrações `PDT_*`, `IA_MNS_*`, Sankhya,
SMTP, Swagger e configurações de armazenamento. Não captura indiscriminadamente o
ambiente inteiro nem inclui `.env` bruto automaticamente. Parâmetros persistidos,
incluindo OAuth do Drive e credenciais de integrações, já estão dentro do dump.

Preserve os segredos efetivamente usados por Mobile e Display: parte do material
que autentica os dispositivos é derivada deles. Rotacioná-los exige plano próprio.
Revise endereços e caminhos ao aplicar o JSON recuperado; não imprima seu conteúdo.

Para adicionar arquivos de configuração, certificados ou outros materiais cuja
cópia você autorize, defina um objeto JSON com nomes simples e caminhos absolutos:

```dotenv
BACKUP_ADDITIONAL_FILES={"proxy.conf":"/etc/nginx/conf.d/pdt.conf"}
```

A chave de backup não pode estar nas raízes coletadas nem nos arquivos adicionais.
Links simbólicos, tipos especiais, raízes sobrepostas e nomes incompatíveis com
recuperação segura em Windows/Linux são rejeitados. O formato suporta até 100 mil
entradas e manifesto de 64 MiB. `BACKUP_MAX_BYTES` limita o total de banco e arquivos
(padrão 1 TiB); preparo e recuperação também exigem espaço temporário.

## Docker e migração das pastas antigas

O Compose monta uma única pasta `<repositório>/storage/pdt-connect` em
`/var/lib/pdt-connect`; a origem precisa existir previamente. Antes de recriar
o container, resgate todas as mídias e os arquivos não persistidos. Execute
`storage:migrate` com a API parada para copiar e conferir origens e destino,
seguindo o [procedimento de armazenamento](storage.md).
Não basta montar uma pasta vazia por cima dos arquivos existentes.

A chave continua fora dessa raiz: configure `BACKUP_KEY_HOST_PATH` com um arquivo
existente, montado somente para leitura em `/run/secrets/pdt-backup.key`.
O banco mantém seu próprio volume PostgreSQL; não o remova. O `.dockerignore`
exclui a raiz de arquivos do build.

## Consistência e execução

A coordenação usa advisory locks no banco **principal**. Requisições HTTP, inclusive
uploads e consultas que gravam cache, mantêm uma licença compartilhada até o handler
terminar. Desconexão do cliente não libera prematuramente uma operação em andamento.
O stream de notificações SSE é somente leitura e fica fora dessa licença.

Jobs de código, scripts agendados, limpeza de sessões e inicializações que gravam
dados participam da coordenação. A captura exclusiva impede novas operações,
aguarda as operações anteriores e copia os arquivos, confere referências, gera o
dump e captura a configuração. Durante esse período a API pode responder **503**;
clientes devem repetir a operação posteriormente. O prazo para drenar é 120 segundos.

Depois da cópia estável, a API é liberada. Compressão, criptografia e envio usam
somente staging privado. Falhas removem o staging local; locks de sessão são
liberados mesmo se o processo cair. Arquivos abandonados por encerramento abrupto
podem precisar de limpeza operacional após confirmar que não há execução ativa.

Todas as instâncias escritoras precisam usar esta versão e compartilhar os mesmos
arquivos persistentes. A coordenação não bloqueia clientes SQL externos, processos
antigos, migrations executadas fora da API ou modificações diretas no disco. Evite
essas escritas durante a captura. Não executar duas implantações com volumes
independentes apontando para os mesmos metadados do banco.

SPEDs, mídias, imagens e releases são conferidos contra os metadados do banco.
Arquivo obrigatório ausente, tamanho/hash divergente ou SPED legado sem metadados
suficientes reprova a geração. Reconcilie esses registros antes de declarar o
backup completo. Órfãos permanentes são preservados no inventário, sem exclusão.

## Formato, publicação e retenção

O conteúdo lógico é:

```text
manifest.json
 database/main.dump
 runtime/environment.json
 files/sped/...
 files/display-media/...
 files/product-images/...
 files/mobile-releases/...
 files/display-releases/...
 files/extra-uploads/...
 files/server-config/...
```

O manifesto registra instalação/geração, versão da aplicação/PostgreSQL/ferramenta,
migrations, período da captura, modo de consistência, contagens por domínio e
SHA-256/tamanho de cada arquivo. Metadados e configuração ficam dentro do pacote.

O formato v1 usa TAR/GZIP com criptografia autenticada AES-256-GCM em registros de
até 8 MiB. HKDF-SHA256 deriva uma chave por pacote com salt aleatório de 16 bytes.
O cabeçalho `PDTBKP01`, tamanho e ordem dos registros são autenticados, e um registro
final autenticado impede aceitar truncamento. Essa divisão permite pacotes grandes
sem exceder o limite de uma mensagem GCM. A recuperação autentica todo o conteúdo
antes de extrair; depois confere o inventário e os hashes. Caminhos absolutos,
travessia `..`, links, duplicações e arquivos não declarados são recusados.

O envio ao Drive é retomável em blocos de 8 MiB; falhas são reconciliadas com a
posição confirmada na sessão. O tamanho e MD5 remoto são comparados ao arquivo
criptografado local. Somente depois a geração recebe estado `complete/verified`.
SHA-256 verifica os arquivos internos e GCM autentica o pacote. A verificação de
integridade não equivale a um ensaio funcional de recuperação.

A retenção mantém as últimas `BACKUP_RETENTION_COUNT` gerações completas e verificadas
**da mesma instalação**. Não remove dumps antigos, pacotes de outra instalação nem
considera upload incompleto como ponto de recuperação. Falha no envio não aciona
retenção. Falha na retenção é registrada no resultado sem invalidar a cópia nova.
Arquivos/sessões incompletos no Drive podem precisar de limpeza administrativa.

## Teste e monitoramento

A tela informa prontidão, retenção e cobertura. Pacotes completos têm link para o
Drive e exigem recuperação operacional; `.dump` antigos continuam identificados
como **banco apenas** e conservam sua confirmação de restauração.

O botão de teste grava um arquivo sintético pequeno, lê e compara seu conteúdo e o
remove. Ele não gera um dump nem comprova a recuperação do banco e dos arquivos.
Histórico, tentativas e notificações configuráveis do job existente continuam ativos.

`GET /code-jobs/backup/google-drive/health`, com JWT e `codeJobs:consultar`, retorna
`healthy`, `lastVerifiedBackupAt`, `maximumAgeHours` e `configured`. Configure seu
monitor externo para alertar quando `healthy=false` (padrão: 36 horas sem geração
completa) ou quando a API estiver inacessível. A implantação do monitor externo não
é automática. O histórico local informa sucesso de publicação; não substitui uma
checagem periódica da existência/integridade do objeto no Drive.

## Recuperação em outro servidor

1. Baixe o `.pdtbackup` completo do Drive e obtenha a chave pela custódia independente.
2. Clone a versão/commit correspondente ao servidor original. Prepare Node/dependências
   e cliente PostgreSQL compatível, extensões e roles necessárias. Mantenha a API
   parada e os jobs/integrações isolados; o CMD Docker padrão executa migrations e
   seed antes da API, portanto não o use para antecipar a recuperação.
3. Para verificar e extrair sem tocar no banco, use uma pasta de destino nova:

```bash
pnpm --filter "./apps/api" run backup:verify --archive /srv/backup/complete.pdtbackup --destination /srv/recovery-verification --key-file /srv/pdt-secrets/pdt-backup.key
```

4. Para recuperar, configure `PDT_RESTORE_DATABASE_URL` no ambiente com a conexão de
   um **banco novo e vazio**. Seu nome pode ser diferente do banco original. Não
   exponha a URL no histórico do terminal nem imprima seu valor. Use outra pasta nova:

```bash
pnpm --filter "./apps/api" run backup:restore --archive /srv/backup/complete.pdtbackup --destination /srv/recovered-pdt --key-file /srv/pdt-secrets/pdt-backup.key
```

Em produção compilada, os equivalentes são `node apps/api/dist/backup/backup-cli.js
verify ...` e `node apps/api/dist/backup/backup-cli.js restore ...`. A ferramenta
não carrega a API nem depende dos parâmetros OAuth existentes no banco antigo.
`PG_RESTORE_PATH` pode identificar o executável; `--database-url-env NOME` permite
outra variável de conexão. O restore usa parada no primeiro erro e transação única,
e recusa banco com objetos de usuário existentes. Não substitui um banco em uso.

5. Confira `runtime/storage-roots.json`. A ferramenta prepara `<destino>/storage/uploads`
   com APKs e demais uploads no layout esperado. A raiz única preparada agora é
   `<destino>/storage`, com `PDT_STORAGE_PATH` no arquivo gerado. Configure ou monte
   essa raiz no servidor novo, incluindo SPED, mídias e imagens de produtos.
6. Recupere os segredos e demais variáveis de `runtime/environment.json` de forma
   protegida, revisando conexão do banco, endereços e caminhos. Arquivos extras ficam
   em `files/server-config` e exigem aplicação manual. Não publique a pasta de recuperação.
7. Recrie/valide grants, especialmente roles somente leitura, e a conectividade das
   integrações. Valide login, permissões, reanálise SPED, imagem/vídeo, imagens de
   produtos e download das duas famílias de APK. Dispositivos exigem validação real
   de autenticação/sincronização. Um restore em isolamento não autoriza disparar jobs reais.
8. Faça o backup final em uma janela estável, desative os escritores do servidor
   antigo e corte a URL pública. Reabilite jobs somente no novo servidor e valide
   seu primeiro backup completo. Preserve o conjunto antigo até validar a operação;
   escritas após o corte exigem reconciliação para retornar ao servidor anterior.

As pastas de destino nunca podem existir previamente. Em falha de autenticação ou
extração, somente a pasta criada pela própria invocação é removida. Falha posterior
no restore conserva os arquivos extraídos para diagnóstico protegido, sem fazer
corte automático da aplicação. Banco e arquivos não compartilham uma transação:
prepare ambos no destino novo e só depois libere a API.

## Dumps antigos

Continuam listados pelo prefixo do nome do banco atual e extensão `.dump`; essa
limitação pertence ao formato antigo. A restauração online legada agora participa
da manutenção e usa transação única/parada em erro. Não recupera arquivos nem
segredos que não estivessem no banco. Os backups novos são identificados pela
instalação e funcionam com outro nome de banco no destino.

## Validação reproduzível

```bash
pnpm --filter "./apps/api" run test:backup
pnpm --filter "./apps/api" run test:backup:integration
pnpm --filter "./apps/api" run build
pnpm --filter "./apps/web" run build
node apps/web/src/pages/configuracoes/acoes-agendadas/backup-google-drive/BackupGoogleDrivePage.browser-test.cjs
```

O ensaio usa Node 24 e Docker. O perfil `pnpm validate:integration` exige sua
execução. A fixture cria PostgreSQL 16 em loopback, aplica as migrations da API
e recupera um pacote sintético em um segundo banco, com chave e arquivos
temporários. `pg_dump` e `pg_restore` rodam no contêiner descartável. O teste
confere o histórico de migrations, os vínculos e sequências, o layout dos sete
domínios de arquivos e a recusa de chave incorreta ou de banco já populado.
Após a restauração, verifica também se o rateio preservou a chave e a data da
pendência de aviso e se a exclusão do tipo remove essa pendência. O recibo
externo do VRMaster continua fora do pacote. No banco restaurado, a suíte
renumera uma loja com [parâmetro próprio](../api/parameters.md#exclusão-e-troca-de-código-da-loja),
confere a mudança da chave e a preservação do valor e verifica se a FK impede a exclusão.
Drive, volumes reais e validação funcional após a troca de servidor seguem os
passos operacionais acima. [Evidência do ensaio](../validation/2026-11-13-backup-recovery.md)

## Referências

- [Serviço de backup completo](../../apps/api/src/backup/full-backup.service.ts), [formato](../../apps/api/src/backup/backup-archive.ts) e [recuperação](../../apps/api/src/backup/backup-cli.ts).
- [Coordenação](../../apps/api/src/backup/backup-coordination.service.ts) e [envio/retenção](../../apps/api/src/backup/backup-drive.ts).
- [Job e API existentes](../../apps/api/src/config/code-jobs/code-jobs.service.ts), [tela](../../apps/web/src/pages/configuracoes/acoes-agendadas/backup-google-drive/BackupGoogleDrivePage.tsx) e [schema](../../apps/api/prisma/schema.prisma).
- [Compose](../../infra/docker/docker-compose.yml), [.env.example](../../.env.example) e [.dockerignore](../../.dockerignore).
- [PostgreSQL: pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html) e [pg_restore](https://www.postgresql.org/docs/16/app-pgrestore.html).
- [Drive: upload retomável](https://developers.google.com/workspace/drive/api/guides/manage-uploads) e [checksums](https://developers.google.com/workspace/drive/api/reference/rest/v3/files).
- [Node.js: criptografia](https://nodejs.org/docs/latest-v20.x/api/crypto.html) e [tar-stream](https://github.com/mafintosh/tar-stream).
