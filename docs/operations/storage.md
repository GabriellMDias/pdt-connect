# Armazenamento central de arquivos

## Organização

`PDT_STORAGE_PATH` define a raiz única dos arquivos da API. Exemplo de produção:

```dotenv
PDT_STORAGE_PATH=/var/lib/pdt-connect
```

```text
/var/lib/pdt-connect/
  sped/                       SPEDs originais
  display-media/objects/      Imagens e vídeos do Display
  display-media/incoming/     Uploads em andamento
  product-images/             Cache persistente de imagens de produtos
  uploads/mobile-updates/     APKs e temporários do Mobile
  uploads/display-updates/    APKs e temporários do Display
  uploads/managed/            Arquivos gerais enviados pelo gerenciador
  uploads/managed-incoming/   Envios do gerenciador em andamento
  uploads/                    Demais uploads permanentes
  backups/                    Dumps legados, preparo e recuperação temporária
```

A raiz é privada, fica fora do build e não é exposta como pasta estática. Downloads
continuam usando os endpoints autorizados de cada funcionalidade. A configuração
da chave de backup fica fora dessa raiz, em custódia própria.

Quando `PDT_STORAGE_PATH` está definida, ela determina todos os caminhos; as antigas
`SPED_STORAGE_PATH`, `DISPLAY_MEDIA_STORAGE_PATH`, `PRODUCT_IMAGE_STORAGE_PATH` e
`BACKUP_WORK_PATH` deixam de determinar locais independentes. Nomes/chaves relativas
no banco permanecem iguais, sem migration SQL nem reenvio de arquivos.

Sem `PDT_STORAGE_PATH`, a aplicação mantém as pastas anteriores para permitir a
transição. Isso aparece como **Armazenamento legado — migração pendente** na tela
de backup. Não há migração automática de arquivos reais ao iniciar a API.

## Migrar uma instalação existente

Antes de alterar os volumes ou a raiz, resgate arquivos que existam apenas no
container antigo. No padrão anterior, mídias podiam estar em
`/usr/src/app/apps/api/storage/pdt-display-media`. Preserve o diretório inteiro,
inclusive `product-images`, e as raízes personalizadas. `docker cp` pode copiar de
um container parado; não remova o container antes do resgate.

Na raiz do repositório, primeiro calcule o plano sem copiar arquivos:

```bash
pnpm --filter "./apps/api" run storage:migrate --destination /srv/pdt-data-new
```

O diretório pai precisa existir e o destino precisa ser **novo**, fora das origens.
O comando lê o `.env` da API/raiz, com variáveis do processo prevalecendo, mas não
imprime conteúdos, nomes individuais ou credenciais. `PDT_STORAGE_PATH` é ignorada
na descoberta das origens antigas. Sem opções adicionais, usa os caminhos legados
efetivos e `apps/api/uploads`, pois o filtro pnpm executa o script dentro de `apps/api`.

Pare todas as APIs/workers que escrevem nas origens e execute a cópia:

```bash
pnpm --filter "./apps/api" run storage:migrate --destination /srv/pdt-data-new --offline-copy
```

Para arquivos resgatados de um container ou caminhos personalizados, especifique
as origens explicitamente. Exemplo:

```bash
pnpm --filter "./apps/api" run storage:migrate --destination /srv/pdt-data-new --source-sped /srv/resgate/sped --source-media /srv/resgate/media --source-products /srv/resgate/media/product-images --source-uploads /srv/resgate/uploads --offline-copy
```

Se a origem de mídias for alterada e produtos tiverem pasta separada, informe também
`--source-products`; configurações antigas explícitas continuam prevalecendo para
esse domínio. Uma origem ausente não é recriada nem suposta como recuperada. Confira
o inventário, os metadados do banco e as funcionalidades antes de concluir o corte.

A migração copia os arquivos, incluindo temporários e dumps antigos, preserva nomes
e confere SHA-256 na origem/destino. Revalida inventário e hashes ao finalizar. Não
sobrescreve destino, não altera o banco nem remove origens. Links, arquivos especiais,
nomes incompatíveis com restauração segura e sobreposição de origens/destino são
recusados. O cache de produtos é separado sem duplicar seu conteúdo na raiz de mídias.

O novo diretório recebe recibo e inventário privados `.pdt-storage-*.json`. Se a
execução falhar, a pasta criada pela própria invocação é removida; um encerramento
abrupto pode deixá-la marcada como incompleta. Não a reutilize sem conferência.

Depois da cópia:

1. Configure `PDT_STORAGE_PATH` com a nova raiz e ajuste acesso para o usuário da API.
2. No Compose, disponibilize o conteúdo em `<repositório>/storage/pdt-connect`. O
   bind monta essa pasta em `/var/lib/pdt-connect` e exige que ela já exista; não
   há criação silenciosa de um diretório vazio. Para outro local no host, ajuste
   somente a origem desse bind.
3. Inicie a API e valide SPEDs, imagens/vídeos, cache de produtos e downloads Mobile/Display.
4. Execute e valide um backup completo no Drive. Preserve as origens até finalizar
   a validação operacional; não exclua automaticamente os arquivos antigos.

A inicialização recusa um recibo incompleto. Sem recibo, se encontrar arquivos nas
raízes legadas conhecidas fora da nova raiz, exige migração antes de iniciar. Isso
previne ativar acidentalmente uma pasta vazia em uma instalação com arquivos antigos.
Essa verificação não enxerga discos/containers que não estejam acessíveis no processo.

Instalações novas, sem arquivos legados, podem iniciar diretamente com a raiz única.
Em Docker, crie previamente a pasta vazia do host e configure o bind e a chave.

## Espaço ocupado e referência para backup

As telas **Arquivos** e **Backup Google Drive** exibem um painel com:

- espaço e quantidade de arquivos por domínio;
- tamanho físico do banco principal;
- arquivos adicionais configurados no backup;
- temporários e artefatos locais de backup, separados;
- total ocupado de referência e referência para o próximo backup.

O endpoint `GET /api/storage/usage` exige JWT e uma das permissões
`codeJobs:consultar` ou `storage:consultar`. Retorna
tamanhos em bytes como strings decimais, evitando perda de precisão; não retorna
caminhos absolutos ou nomes de arquivos. Há cache de até 30 segundos e medições
simultâneas são agrupadas. Erros de acesso ou banco são marcados como indisponíveis,
com totais parciais; não são substituídos por zero.

A medição usa tamanho lógico dos arquivos e `pg_database_size(current_database())`
para o banco principal, incluindo seus índices e armazenamento interno. Não mede
WAL, logs, imagens Docker, espaço livre da partição ou outros bancos externos.
Pastas sobrepostas conhecidas são separadas para não duplicar o cache de produtos.
A varredura ocorre com o sistema em uso, portanto pode variar durante uploads/jobs.

O campo `temporaryBytes` soma várias áreas, incluindo `uploads/mobile-updates/tmp`
e `uploads/display-updates/tmp`. Se a API avisar que falhou ao remover uma APK
temporária, confira o volume e a permissão de exclusão da API no canal afetado.
A limpeza cobre apenas o envio rejeitado. Arquivos antigos ou deixados por uma
interrupção exigem avaliação separada. Uma pasta `tmp` pode conter envios ativos.
[Mobile](../api/mobile-releases.md) · [Display](../api/display-releases.md)

**A referência do backup não é o tamanho previsto do pacote comprimido.** Ela soma
arquivos permanentes + banco físico + arquivos adicionais. Temporários e backups
locais entram no ocupado, mas não no novo pacote. O dump lógico, a compressão e o
manifesto alteram o tamanho final. O tamanho exato só existe depois da geração.

## Recuperação de publicações Android

Para as APKs novas, cada envio usa um UUID no nome interno, inclusive quando
dois operadores enviam a mesma versão e o mesmo build. A API usa o caminho
`MobileAppRelease.storagePath` para localizar cada arquivo. Os caminhos antigos
continuam válidos e o nome apresentado no download permanece igual. Preserve
os nomes do volume ao migrar ou restaurar os dados.

Durante uma atualização com versões distintas da API, evite publicações e
edições simultâneas no mesmo canal até que todas as instâncias usem o
[lock transacional](../validation/2026-12-18-android-release-concurrency.md).

### Confirmação pendente de uma release

Se a API recebeu o ID após o `INSERT` e perdeu a confirmação do `COMMIT`,
ela registra um aviso e preserva a APK. Um erro no envio pode coexistir com
uma release publicada. Confira o histórico administrativo do canal pelo ID
e pelo build antes de repetir o envio. Se o registro existir, confira o
estado de publicação e compare tamanho e SHA-256 do download por ID com a
APK original. O endereço `latest` pode apontar para outra versão.

### Conferir APKs após uma interrupção

Após uma interrupção de upload, perda de confirmação ou restauração, a equipe
de API de Releases e Operação pode conferir os dois canais com
[`releases:audit`](../../apps/api/src/mobile-updates/android-release-audit-cli.ts).
O comando executa um `SELECT` em transação somente leitura e encerra a conexão
antes de ler os arquivos. Inclui rascunhos e versões antigas. A leitura integral
das APKs vinculadas pode consumir bastante I/O.

1. Confirme que o PostgreSQL e o volume são cópias isoladas da mesma instalação
   e do mesmo momento, sem gravações em andamento. Um envio move a APK antes do
   `INSERT`. Uma exclusão pode retirar o registro antes de remover o arquivo.
2. Disponibilize `RELEASE_AUDIT_DATABASE_URL` apenas no ambiente do comando, com
   usuário, host e banco explícitos e acesso de leitura a `public."MobileAppRelease"`.
   Evite imprimir a URL ou passá-la como argumento. O diagnóstico ignora
   `DATABASE_URL` e não carrega `.env`.
3. Identifique a pasta **uploads** da cópia. No modo centralizado ela fica em
   `<raiz>/uploads`. No legado, use a cópia do diretório `uploads` da API.
   Confira se os subdiretórios dos canais correspondem ao histórico esperado.
   Um resultado todo zerado também pode indicar seleção incorreta do banco e do volume.
4. Na raiz do repositório, com as dependências instaladas, execute em PowerShell.

```powershell
$uploads = (Resolve-Path -LiteralPath (Read-Host "Pasta uploads da cópia isolada")).Path
pnpm --filter ./apps/api run releases:audit --uploads "$uploads"
```

Com a API compilada, use diretamente `node apps/api/dist/mobile-updates/android-release-audit-cli.js --uploads "$uploads"` para consumir o JSON e o código de saída sem mensagens do pnpm.

| Saída do processo Node | Como interpretar |
| --- | --- |
| `0` | Os dois canais têm `records` igual a `verified`, sem pendências nas pastas examinadas. |
| `1` | Conferência incompleta, sem relatório. Confira os destinos, a leitura do banco e do volume, links simbólicos e alterações concorrentes. |
| `2` | Há ocorrências para revisar. Preserve os arquivos e examine cada canal no relatório. |

O JSON separa `PDT_MOBILE` e `PDT_DISPLAY`. O [inventário](../../apps/api/src/mobile-updates/android-release-audit.ts)
considera apenas arquivos `.apk` diretamente em `android` e `tmp` de cada canal.

- `temporary` conta envios possivelmente ativos. `unreferenced` conta arquivos
  finais sem referência observada. Verifique os caminhos no ambiente autorizado
  e repita a conferência com uma cópia estável antes de concluir que há resíduos.
- `issues` identifica a release por ID. Em `path` ou `duplicate`, confira o
  produto, o caminho persistido e os demais vínculos. Barras invertidas podem
  funcionar no download e impedir o backup. O inventário preserva esse vínculo.
- Em `missing`, `size`, `sha256` ou `metadata`, interrompa a distribuição da
  cópia afetada e compare a origem assinada, o histórico e o backup confiável.
  Encaminhe a divergência ao responsável pela release antes de qualquer correção.

O comando não altera registros, move arquivos ou autoriza exclusões. Depois
de uma recuperação autorizada, repita a conferência e valide o download por ID.
O resultado não atesta a assinatura nem a instalação no aparelho.
[Testes reproduzíveis](../testing.md#conferência-de-releases-android)

## Gerenciador de arquivos

Acesse **Configurações → Arquivos** (`/configuracoes/arquivos`). A tela permite
navegar por pastas e áreas, pesquisar na pasta atual, enviar arquivos gerais,
baixar arquivos e acompanhar o espaço ocupado. A lista tem paginação de 50 itens,
com pastas primeiro e ordenação por nome antes de paginar.

As permissões são administrativas e abrangem todos os arquivos dos domínios
listados, independentemente de loja ou proprietário do cadastro original:

| Permissão | Acesso |
| --- | --- |
| `storage:consultar` | Abrir a tela, consultar nomes/pastas e medir espaço, incluindo o banco |
| `storage:baixar` | Baixar e visualizar o conteúdo dos arquivos |
| `storage:enviar` | Enviar arquivos gerais |
| `storage:editar` | Renomear arquivos gerais |
| `storage:excluir` | Excluir arquivos gerais, mediante confirmação na tela |

A migration `20261020180000_storage_file_management` cadastra as permissões,
sem concedê-las automaticamente aos usuários existentes. Aplique as migrations
antes de usar a tela e atribua somente as operações necessárias; o administrador
do sistema mantém o acesso padrão. Os controles da interface e os endpoints
validam cada operação separadamente.

Envios ficam em `uploads/managed/<uuid>--<nome>` dentro da raiz única. Nomes
repetidos são aceitos sem sobrescrever arquivos. O limite padrão é **100 MiB por
arquivo**, ajustável com `STORAGE_FILE_MAX_BYTES` antes de iniciar a API; ajuste
também limites de corpo/tempo no proxy se houver. Arquivos vazios, nomes reservados,
caminhos e arquivos ocultos são recusados. Não há substituição de conteúdo.

SPEDs, mídias, imagens de produtos e APKs podem ser consultados e baixados;
renomear/excluir fica restrito aos arquivos gerais, preservando referências no
banco. A gestão específica e os uploads desses domínios continuam em seus cadastros.
Pastas temporárias, backups, arquivos adicionais do servidor e configurações
sensíveis não aparecem no navegador. Downloads autenticados usam cabeçalho Bearer,
sem token na URL, com resposta como anexo e sem cache. Links e caminhos que saiam
das áreas autorizadas são recusados.

Há prévia para PNG/JPEG/WebP e MP4/WebM até 25 MiB e TXT/CSV/LOG até 512 KiB.
Textos são exibidos como texto, sem executar HTML; formatos como SVG/HTML e os
demais tamanhos são oferecidos apenas para download. Downloads usam o navegador
e podem exigir memória proporcional ao arquivo.

Arquivos gerais entram no próximo **backup completo do Google Drive**, pelo
domínio `extra-uploads`, sem configuração adicional. `managed-incoming` conta
como temporário e não entra no pacote. Renomear/excluir altera o servidor e os
próximos backups; gerações já existentes no Drive permanecem sujeitas à retenção
configurada. As operações participam da coordenação já existente com o backup.
A medição em cache é invalidada após alterações de arquivos gerais.

## Recuperação

`backup:restore` agora prepara `<destino>/storage` como raiz única e grava
`PDT_STORAGE_PATH` em `runtime/storage-roots.json`. Configure ou monte essa raiz na
API nova. O formato dos pacotes `.pdtbackup` continua compatível com os backups
anteriores; o mapeamento ocorre ao preparar a recuperação.

## Validação

```powershell
pnpm --filter "./apps/api" run test:storage
pnpm --filter "./apps/api" run build
pnpm --filter "./apps/web" run build
pnpm --filter "./apps/web" run test:backup
pnpm --filter "./apps/web" run test:storage
pnpm --filter "./apps/api" run test:storage:permissions
```

Os testes usam somente arquivos sintéticos em diretórios temporários, incluindo
cópia verificada, caminhos do banco preservados, backup/restauração centralizados,
contagem sem duplicação e indisponibilidade de medição. Dados reais e arquivos de
produção não foram migrados durante o desenvolvimento.

Consulte o [guia de backup](backup-restore.md) e a documentação do
[PostgreSQL sobre tamanhos de banco](https://www.postgresql.org/docs/16/functions-admin.html#FUNCTIONS-ADMIN-DBSIZE).
