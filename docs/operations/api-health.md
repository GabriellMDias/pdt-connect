# Saúde da API

As sondas HTTP da API respondem sem credenciais e com `Cache-Control: no-store`. O corpo contém apenas `status`. As mesmas respostas estão no Swagger da instância.

| Sonda | Resposta | Uso |
| --- | --- | --- |
| `GET /api/health/live` | `200` com `{"status":"ok"}` quando o processo consegue responder | Checar o listener e o processo sem depender do banco |
| `GET /api/health/ready` | `200` com `{"status":"ok"}` se o Prisma executar `SELECT 1`. `503` com `{"status":"unavailable"}` em falha ou após 500 ms de espera | Checar o acesso da API ao PostgreSQL principal com a conexão de runtime |

As sondas ficam disponíveis após o listener subir. O `ready` mede conectividade com o banco principal. Compatibilidade do schema, VRMaster, Sankhya, Drive, armazenamento e rotinas de negócio têm verificações próprias. As sondas dispensam o lock de manutenção do backup. Durante o backup, podem responder `200` enquanto rotas de produto recebem a recusa de manutenção. [Backup e restauração](backup-restore.md)

O prazo de 500 ms limita a espera do HTTP. Requisições concorrentes compartilham uma consulta. Se a espera expirar, a API continua retornando `503` até a consulta pendente encerrar, quando uma nova sonda pode testar novamente. Erros do driver, endereços e credenciais ficam fora da resposta.

Se uma conexão ociosa do pool de coordenação de backup cair, o driver a remove e a API registra um aviso fixo. Novas operações de manutenção voltam a abrir conexões pelo pool. [Comportamento do pool PostgreSQL](https://node-postgres.com/apis/pool#error)

## Diagnóstico local

```bash
curl -i http://127.0.0.1:4495/api/health/live
curl -i http://127.0.0.1:4495/api/health/ready
```

Com `live` em `200` e `ready` em `503`, confira o estado do PostgreSQL principal, o acesso da credencial de runtime e a saturação do pool. Se as duas rotas estiverem inacessíveis, confira primeiro o listener, o estado do processo e o caminho até a API. A escolha do consumidor, da frequência e da reação em implantação segue a decisão operacional do ambiente.

`pnpm --filter ./apps/api exec node --test test/health.http.cjs` exercita o contrato com PostgreSQL descartável. O perfil de integração executa a mesma prova. [Evidências](../validation/2026-11-13-api-health.md)
