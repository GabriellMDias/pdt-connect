> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Diagnóstico de playlists do PDT Display

Revisão de código em 27/10/2026, a partir do commit `2ca8d48`.
Esta análise usa o código local e o erro fornecido; o banco, os arquivos e os
logs históricos do servidor não foram consultados.

## Erro confirmado ao desvincular ou reordenar

`DisplayPlaylistService.replacePositions` usava posições temporárias `-1`,
`-2`, etc. A migration `20260905183000_display_playlist_schedules` exige
`DisplayMediaPlaylistAssignment.position >= 0`, além de unicidade por Display.
Ao desvincular uma playlist com outra associação restante, a reorganização
violava o CHECK. A reordenação também falhava, independentemente do conteúdo
das playlists. A remoção da última associação não passava por esse problema.

A correção usa uma faixa temporária acima da maior posição atual e depois
normaliza para `0..n-1`, mantendo a transação e o lock por Display. Também
considera lacunas nas posições, por exemplo após manutenção externa.
Não exige migration ou alteração da restrição do banco.

A linha com `-1` no erro corresponde a uma associação que o código tentava
reposicionar; não identifica necessariamente a playlist escolhida para remover.
O erro desfaz toda a transação de desvinculação. Essa operação não altera
`DisplayMediaPlaylistItem`, `DisplayMedia` ou os arquivos das mídias.

## Revisão do desaparecimento de conteúdo

Não foi identificado, nos caminhos revisados, um mecanismo automático que
esvazie playlists por arquivo ausente. Isso não estabelece a causa histórica
do incidente nem exclui problemas em uma versão diferente no servidor.

| Caminho revisado | Comportamento encontrado |
| --- | --- |
| Consulta da playlist e manifesto da TV | Retornam os itens cadastrados no banco, sem removê-los por indisponibilidade do arquivo. |
| Download/prévia de arquivo ausente | Retorna erro de arquivo indisponível; preserva o cadastro e os itens. |
| Edição do título/tempo e reordenação de itens | Atualizam metadados ou posições, sem substituir a coleção por uma lista vazia. |
| Remoção de item na tela | Envia DELETE para um item específico, com permissão `display-media:gerenciar`; não exige confirmação adicional na tela e preserva o arquivo. |
| Exclusão de playlist | Apaga os itens por cascade; o vínculo com um Display impede excluir a playlist até desvinculá-la. |
| Desvinculação de playlist/exclusão de Display | Remove associações com o Display, preservando playlists, itens e mídias. |
| Geração do backup completo | Lê referências e inventário; se falta arquivo ou tamanho/hash divergem, aborta o backup. Não limpa referências. |
| Migração do armazenamento | Copia/verifica arquivos e preserva as origens, sem alterar itens de playlists. A raiz configurada deve apontar para a cópia efetiva. |
| Gerenciador de arquivos | Exclui apenas arquivos gerais em `uploads/managed`; mídias do Display são consultáveis/baixáveis. |

Os arquivos ficam separados do banco. Uma raiz/volume incorreto pode deixar
mídias indisponíveis para reprodução e prévia, mas, por si só, não faz a playlist
passar a ter zero itens no cadastro.

A limpeza manual relatada é compatível com o sintoma **se removeu também os
registros de `DisplayMediaPlaylistItem`**. A FK de mídia é `ON DELETE RESTRICT`:
excluir um cadastro `DisplayMedia` ainda referenciado é bloqueado, portanto uma
limpeza desses cadastros exige remover antes seus itens ou alterar as proteções.
Uma restauração de um banco antigo também pode retornar playlists a um estado
anterior. São hipóteses que precisam de evidência do servidor.

As tabelas de playlists/itens não registram quem excluiu um item, nem mantêm
histórico dos itens excluídos. `updatedAt` da playlist ajuda a localizar alterações
pela API, mas também muda ao editar título/tempo, adicionar ou reordenar itens.
SQL manual pode não atualizar esse campo. Esses timestamps não provam autoria
ou a causa do esvaziamento.

## Como concluir a investigação no servidor

1. Identificar a versão em execução e as duas playlists. Distinguir "zero itens"
   de "itens presentes com arquivo indisponível" usando a consulta abaixo.
2. Comparar uma cópia isolada do dump anterior à limpeza com o estado atual,
   verificando IDs de playlists, itens, mídias e chaves de armazenamento.
3. Conferir o comando/registro da limpeza manual e logs HTTP preservados para
   `DELETE /api/display-media/playlists/:id/items/:itemId` e exclusão de playlists.
   A aplicação pode não ter registrado requisições bem-sucedidas ou sua autoria.
4. Para itens ainda cadastrados, comparar `storageKey` com os arquivos na raiz
   efetiva (`PDT_STORAGE_PATH/display-media`, ou o caminho legado configurado).
5. Recuperar vínculos/arquivos somente após identificar a origem correta; a
   comparação de dumps pode usar o procedimento de recuperação isolada em
   [backup e restauração](../operations/backup-restore.md).

Consulta somente de leitura para inventariar o estado atual:

```sql
BEGIN TRANSACTION READ ONLY;

SELECT p.id, p.title, p."createdAt", p."updatedAt",
       (SELECT count(*) FROM "DisplayMediaPlaylistItem" i
        WHERE i."playlistId" = p.id) AS itens,
       (SELECT count(*) FROM "DisplayMediaPlaylistAssignment" a
        WHERE a."playlistId" = p.id) AS displays
FROM "DisplayMediaPlaylist" p
ORDER BY p.title, p.id;

SELECT i."playlistId", i.id AS "itemId", i.position,
       m.id AS "mediaId", m."storageKey"
FROM "DisplayMediaPlaylistItem" i
JOIN "DisplayMedia" m ON m.id = i."mediaId"
ORDER BY i."playlistId", i.position;

COMMIT;
```

## Validação local

`npm --prefix apps/api run test:display-playlists` executa as suítes Jest
relacionadas e o teste de integração com PostgreSQL embarcado (PGlite). O teste
aplica as migrations reais de mídias/agendamentos e traduz os delegates Prisma
usados pelo serviço para SQL. Verifica remoção, troca de ordem, lacunas, última
associação, isolamento entre Displays, preservação de conteúdo e rollback em
falha de atualização da revisão. A concorrência dos advisory locks e o adapter
Prisma/servidor de produção não são simulados nesse teste.

Antes da correção, o teste reproduziu o mesmo CHECK e código `23514` do incidente.
As suítes de mídia/backup também verificam arquivo de mídia ausente sem limpeza
de itens e rejeição do backup incompleto, respectivamente.

Resultado local: 71 testes Jest passaram nas nove suítes selecionadas, além dos
cinco cenários SQL (seis entradas no relatório Node incluindo o teste agrupador).
O build da API e `git diff --check` também passaram. A correção ainda precisa
ser publicada no servidor; não houve implantação ou alteração dos dados de produção.
