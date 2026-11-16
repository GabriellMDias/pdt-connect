# Pareamento do PDT Display — 2026-11-16

Rodada iniciada sobre `c130b76` na `main`. Acrescenta contrato derivado e provas do ciclo existente de pareamento, entrega da credencial e unlink. Mantém serviços, guards, DTOs de validação, estrutura de banco e comportamento dos aplicativos. As alterações TypeScript são metadados Swagger e classes de resposta para documentação. [Estratégia de testes Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Cenário | Resultado observado |
| --- | --- |
| Instalação e segredo de sessão | UUID inválido recusado sem escrita; normalização da instalação e alias pendente preservados. Segredo ausente, incorreto e identificador inexistente recebem a mesma recusa. |
| Renovação e código expirado | Mesmo aparelho físico, novo segredo, segredo anterior recusado. Consulta pendente retorna `EXPIRED`; busca administrativa retorna `410`. |
| Permissões e código consumido | Operador precisa de JWT e `displays:vincular`. Concessão de edição isolada não permite vínculo. Código normalizado aceito uma vez; TV vinculada recusa novo pedido de pareamento. Credenciais de operador e de TV são recusadas na finalidade oposta. |
| Cliente real e heartbeat | O cliente HTTP do Display inicia e consulta pareamento e envia heartbeat para loopback. IDs lógico e físico permanecem distintos. Repetir a entrega conserva a credencial. Telemetria chega ao PostgreSQL; payload aninhado inválido é recusado e campos opcionais anuláveis são aceitos. Versão de app enviada como `null` preserva a última versão persistida. |
| Revogação e preservação | Versão obsoleta de unlink retorna conflito sem mutação. Versão atual invalida a credencial e incrementa a revisão, preservando Display lógico e associação de playlist. O cliente recebe `401` com a credencial antiga e a instalação pode iniciar novo pareamento. |
| Janela de entrega | Encerrar a janela recusa a consulta de pareamento, mantendo válido o heartbeat com a credencial já emitida. |
| Reivindicação concorrente | Duas telas chegam ao lock da mesma TV; após liberar, um vínculo retorna `200`, outro `409`, e somente a tela vencedora fica associada. |
| Rate limit e persistência | Limite por IP recusa uma segunda instalação com `429` antes de gravar. As linhas de dispositivos consultadas contêm HMACs de 64 caracteres e não contêm os códigos, segredos e credenciais rastreados pelo ensaio em texto puro. |

São oito cenários agrupados em um teste principal. A fixture cria PostgreSQL 16 exclusivo, aplica as migrations versionadas e usa a role de runtime sem DDL. Login, JWT, controllers, guards e serviço são reais. Os providers de clima e publicação de APK são substituídos por objetos vazios, pois suas rotas não são chamadas. O cliente `display-api.ts` usa a implementação real de fetch; apenas `ENV.API_URL` aponta para a fixture. [Suíte HTTP](../../apps/api/test/display-pairing.http.cjs)

A disputa mantém um lock de linha pela conexão administradora da fixture e consulta `pg_blocking_pids` até observar os dois pedidos de vínculo bloqueados. Atualiza o snapshot de estatísticas entre consultas; libera a transação e aguarda tarefas pendentes em `finally`. A prova exercita a concorrência na reivindicação da mesma TV por telas diferentes. Outros entrelaçamentos de link/unlink e perda de resposta permanecem fora dessa prova.

Na revisão `b7976f4`, o OpenAPI parcial cobre exatamente três rotas da TV: início (`201`), consulta e heartbeat (`200`). As respostas chamadas nessas rotas são verificadas por Ajv contra a exportação dos decorators reais. O teste da exportação impede conexões/listeners e verifica determinismo, estados pendente/vinculado, objetos de telemetria, enums e nulls. Os metadados do heartbeat passaram a descrever seus objetos aninhados e a aceitação de `null` já existente nos validadores.

O contrato foi depois ampliado e renomeado para [dispositivo Display](../references/api/display-device.openapi.json). As fontes exatas desta evidência continuam disponíveis por `git show b7976f4:docs/references/api/display-pairing.openapi.json` e `git show b7976f4:apps/api/test/display-pairing-openapi.test.cjs`.

As rotas administrativas de lookup, criação, link e unlink entram no ensaio com assertions de resposta e efeitos persistidos. Seus schemas completos de configuração e diagnóstico não foram acrescentados a esse OpenAPI. O inventário geral continua parcial; os quatro contratos exportados agora cobrem 29 operações, com 89 resumos Swagger entre 364 rotas declaradas.

## Validação local

Com Node 24.13.0 e pnpm 10.34.9:

| Comando | Resultado |
| --- | --- |
| `pnpm docs:generate` | 92 artefatos gerados. |
| `pnpm validate:foundation` | Referências e links válidos; 11 testes de documentação e seis de política aprovados, em 56 s. |
| `pnpm validate:integration` | Dez checks aprovados em 352 s; quatro testes de exportação e 39 testes HTTP, contando os agrupadores. |
| `pnpm run build:api` | Aprovado. |
| `pnpm --filter ./apps/api exec eslint src/display/display.controller.ts src/display/dto/display-heartbeat.dto.ts src/display/entities/display-pairing.entity.ts` | Aprovado, sem aplicar correções. |
| `pnpm --filter ./apps/api run test --runInBand display.service display-admin.controller display-heartbeat` | Três arquivos, 33 testes aprovados. |

A integração também aprovou os 24 cenários Mobile, a recuperação de backup, o upgrade desde `v1.1.2`, a paridade PostgreSQL de 125 tabelas/1.362 colunas e as jornadas de navegador do Dicionário, exemplos UI, arquivos, backup e Report Builder. Os oito cenários novos do Display passaram no conjunto HTTP. As fixtures descartáveis foram encerradas; nenhum teste foi ignorado nos quatro contratos ou na suíte HTTP.

O Jest retornou código zero e registrou aviso de trabalho assíncrono no encerramento. A investigação desse aviso ficou no plano; a execução focada não equivale à suíte unitária completa da API.

Na preparação, foram corrigidos os dias da semana da fixture para o contrato físico `1..7`, a composição Swagger anulável e a asserção que interpretava `application.version=null` como limpeza. O comportamento do serviço foi preservado. Na retomada de 2026-11-16, Docker estava parado; o teste recusou executar sem a infraestrutura, que foi iniciada localmente antes da repetição.

## Limites e continuidade

O ensaio comprova o ciclo HTTP no servidor e o uso de três funções do cliente da TV. SecureStore, o hook React de reconexão, navegação por controle remoto, reprodução, APK instalado e rede real seguem o [roteiro de Android TV](../api/display-pairing.md#validação-e-teste-em-android-tv) e a [H-03](../human-actions.md#h-03). Configuração, conteúdo e diagnósticos administrativos pedem incrementos próprios conforme risco.

Não houve implantação, mudança de ambiente de produção, alteração de dependências ou de workflows. A execução remota e a proteção de branch permanecem na [H-01](../human-actions.md#h-01). [Contrato canônico](../api/display-pairing.md) · [Plano de adoção](../implementation-plan.md)
