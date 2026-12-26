# Limpeza de uploads Android rejeitados — 2026-12-15

Na base `0e648a7`, os testes de [Mobile](2026-11-19-mobile-releases.md) e
[Display](2026-11-16-display-releases.md) registravam temporários após um
`400`. Com as novas expectativas e a implementação anterior, os dois testes
falharam. O Multer já tinha gravado o arquivo quando o DTO rejeitou a versão.
O método do controller e seu `finally` não chegaram a executar.

## Reprodução local

Com Docker disponível, execute na raiz do workspace usando Node 24 e pnpm.

```powershell
pnpm --filter ./apps/api exec node --test test/mobile-release.http.cjs test/display-release.http.cjs
```

As duas fixtures usam PostgreSQL 16 descartável, pastas temporárias e bytes
sintéticos. Com o [interceptor compartilhado](../../apps/api/src/mobile-updates/android-release-cleanup.interceptor.ts),
`pnpm test:contracts` passou com 283 testes HTTP e nenhum ignorado.

- [Mobile](../../apps/api/test/mobile-release.http.cjs) preservou os bytes de outro arquivo em `tmp`, a lista de APKs finais e a mensagem de validação. Ao simular falha na remoção, a API manteve o `400` sem criar uma release.
- [Display](../../apps/api/test/display-release.http.cjs) recusou versão inválida e build fracionário sem deixar arquivos ou cadastros novos.
- Os dois canais mantiveram os retornos de build duplicado (`409`) e excesso de tamanho (`413`). Uma falha induzida no banco após a movimentação da APK preservou o destaque anterior e removeu o arquivo final da tentativa.

O arquivo adicional simula um envio em andamento. Publicações simultâneas,
queda do processo e recuperação de resíduos antigos seguem fora dessa prova.
[Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
