# Publicações Android simultâneas — 2026-12-18

Na `main` local, a partir de `0e648a7` com a [limpeza de temporários](2026-12-15-android-upload-cleanup.md), duas publicações Mobile deixaram dois destaques. Ao repetir a mesma versão e build no mesmo milissegundo, a tentativa rejeitada removeu a APK da release aceita. No Display, o build 13 recebeu `201` após a gravação concorrente do 14.

## Reprodução

Na raiz, com Node 24, pnpm e Docker disponíveis, execute o teste dos dois canais.

```powershell
pnpm --filter ./apps/api exec node --test test/mobile-release.http.cjs test/display-release.http.cjs
```

O comando passou nos 21 cenários e nos dois testes que os agrupam. A execução local de `pnpm test:contracts` aprovou 28 testes OpenAPI e 298 HTTP, sem testes ignorados.

Cada teste usa PostgreSQL 16 descartável, permissões reais da API e APKs sintéticas em diretório temporário. A [barreira da fixture](../../apps/api/test/support/release-concurrency.cjs) suspende a primeira gravação em um trigger. A segunda requisição só começa após o PostgreSQL indicar a primeira espera. A fixture verifica as duas esperas com `pg_blocking_pids` antes de liberar a gravação.

| Requisições na ordem observada | Resultado esperado |
| --- | --- |
| Mobile publica 32 e depois 31 | Os dois arquivos continuam disponíveis. Só o 31 fica em destaque. |
| Mobile repete o 33 com bytes diferentes e relógio fixo | A segunda criação recebe `409`. O download entrega os bytes da primeira e o SHA-256 confere. |
| Mobile altera a obrigatoriedade e depois o changelog | O segundo PATCH preserva a obrigatoriedade. |
| Mobile perde a confirmação da criação do build 34 | A API responde `500`. O reenvio recebe `409` e a APK original continua disponível. |
| Display publica 14 e depois tenta publicar 13 | O 13 recebe `409`. O 14 mantém destaque, bytes e ETag. |
| Display exclui uma release enquanto outro operador a edita | A exclusão retorna `204`, a edição recebe `404` e a release anterior recupera o destaque. |

O [serviço](../../apps/api/src/mobile-updates/mobile-updates.service.ts) usa `READ COMMITTED` e lock transacional por produto e plataforma. A primeira consulta de build evita trabalho em conflitos já conhecidos. A segunda, após o lock, considera o último commit. A movimentação e o cálculo do hash da APK ficam fora da transação. O [armazenamento](../../apps/api/src/mobile-updates/mobile-updates.storage.ts) separa os arquivos por envio.

Para testar a [confirmação pendente](../operations/storage.md#confirmação-pendente-de-uma-release), a fixture Mobile aguarda a conclusão da transação real e simula uma falha ao devolver o resultado ao serviço. A perda de conexão é simulada na aplicação. O teste confere o registro, o arquivo, o download e o conflito no reenvio.

O lock coordena as instâncias que usam a mesma chave. A prova não cobre interrupção do processo, escrita direta no banco nem instalação em aparelhos. [Mobile](../../apps/api/test/mobile-release.http.cjs) · [Display](../../apps/api/test/display-release.http.cjs) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
