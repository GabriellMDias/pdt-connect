# Parâmetros da aplicação

O domínio consulta definições existentes e edita seus valores no PostgreSQL próprio. A API de Configuração mantém a resolução; a Web de Parâmetros é o consumidor administrativo. [Controller](../../apps/api/src/config/parameters/parameters.controller.ts) · [Serviço](../../apps/api/src/config/parameters/parameters.service.ts) · [OpenAPI gerado](../references/api/parameters.openapi.json) · [Dicionário das três tabelas](../references/database/configuration.md#publicparameterdefinition)

## Rotas e acesso

| Rota | Contrato atual |
| --- | --- |
| `GET /api/parameters?storeId=...` | `parameters:consultar`; lista definições e valor efetivo, ordenadas por `groupId`/`code` no PostgreSQL |
| `GET /api/parameters/:code?storeId=...` | `parameters:consultar`; retorna `code`, `type`, `scope`, `value` e `source` |
| `PATCH /api/parameters/:code` | `parameters:editar`; grava um valor e retorna a projeção efetiva do escopo gravado com `200` |

Todas exigem JWT de usuário ativo. Consulta e edição são permissões independentes; uma não concede a outra. O usuário zero mantém o bypass administrativo. Os guards consultam códigos ativos sem limitar a operação ao `storeId` da concessão: uma concessão associada a uma loja também permite consultar/editar outra e o escopo global. A [H-09](../human-actions.md#h-09) acompanha a definição do alcance administrativo; esta rodada preserva a política atual.

Não existem POST de definição nem DELETE de valor neste controller. O teste de e-mail é de outro controller e não integra este OpenAPI parcial.

### Como selecionar a loja

| Operação | Valor global | Valor por loja |
| --- | --- | --- |
| Listar ou consultar (GET) | Omita `storeId` da URL. | Use uma única ocorrência de `?storeId=9101`. |
| Gravar (PATCH) | Envie `{"value":"exemplo"}` ou `{"value":"exemplo","storeId":null}`. | Envie `{"value":"exemplo","storeId":9101}`. |

O ID deve estar entre 1 e 2147483647. Na URL use apenas dígitos decimais, inclusive zeros à esquerda. Repetições, colchetes, espaços, sinal, vazio, zero, frações e notação científica retornam `400`. No PATCH, envie um inteiro JSON. A API recusa `storeId` na URL mesmo quando coincide com o corpo. Use o nome exato do campo. Variações como `store_id`, `storeID` e `storeId[]` também são recusadas. Campos extras sem relação com o seletor continuam ignorados.

Um ID positivo sem valor próprio pode retornar o global mesmo que a loja não exista. O GET resolve a configuração e não comprova a existência da loja. A FK continua impedindo a criação de um valor para uma loja inexistente.

## Resolução e ausência

`ParameterDefinition` identifica código sensível a maiúsculas, tipo, escopo e grupo opcional. `ParameterGroup` organiza a apresentação. `ParameterValue.value` é texto bruto; a unicidade é por definição e `tenantKey`, que recebe `GLOBAL` ou `STORE:<id>`. `storeId` é o vínculo físico opcional com a loja. Não há CHECK físico que alinhe esses campos ao escopo da definição.

A listagem, a consulta individual e a leitura interna usam a mesma regra. Quando há loja, procuram o par `STORE:<id>` e `storeId=<id>`. Se não houver valor aplicável, procuram `GLOBAL` com `storeId=null`. Ignoram registros com vínculo inconsistente antes de interpretar ou mascarar o valor.

O `scope` da definição continua orientando a gravação. Na leitura, um valor global legado de definição STORE pode servir de fallback e um valor por loja de definição GLOBAL pode ser escolhido se o vínculo for coerente.

| Situação | Listagem | GET individual |
| --- | --- | --- |
| Definição ausente | Código ausente | `404` sem código de valor ausente |
| Definição sem valor aplicável | `value=null` e `source=null` | `404` com `code=parameter_value_not_set` |
| Literal JSON `null` | `value=null` com origem, sem `valueError` | `200` com `value=null` e `source=GLOBAL` ou `STORE` |
| JSON armazenado inválido | `200`. Apenas o item afetado traz `value=null`, a origem e `valueError=parameter_invalid_json` | `409` com `code=parameter_invalid_json`, `source`, `statusCode` e mensagem sem o conteúdo |
| INT inválido ou sem representação inteira segura | `200`. Apenas o item afetado traz `value=null`, a origem e `valueError=parameter_invalid_integer` | `409` com `code=parameter_invalid_integer`, `source`, `statusCode` e mensagem sem o conteúdo |

### JSON inválido

A API escolhe a origem antes de interpretar o JSON. Um valor de loja inválido impede o uso do global nessa loja. Um global inválido preserva a leitura das lojas com valor próprio válido. Consultar mantém os registros intactos. O diagnóstico omite o texto armazenado e a mensagem original do parser.

O serviço interno lança `InvalidParameterJsonError` ao interpretar JSON inválido, inclusive na leitura sem máscara. A API aplica a [máscara administrativa](#segredos-e-falhas) antes da conversão.

Atualize a API e a Web antes de corrigir os valores. A API anterior pode retornar `500` ao ler o JSON inválido. A Web anterior pode mostrar um campo vazio ao ignorar `valueError`. Recarregue a tela após a atualização. A correção usa o PATCH existente e não exige conversão em massa.

### Lista de prestadores

O parâmetro global `vr.prest_serv` exige um objeto com a lista `cpfs`. Cada item deve ser um número finito ou texto com pelo menos um dígito. A [validação compartilhada](../../apps/api/src/config/parameters/contractor-list.ts) preserva a normalização existente. Ela confere a estrutura, sem validar dígitos verificadores.

Antes de atualizar, confira o formato em ambiente autorizado. Um JSON legível com estrutura incompatível continua visível para edição. O PATCH recusa essa estrutura com `400` e mantém o registro. A [sincronização de funcionários](../../apps/api/src/config/code-jobs/code-jobs.service.ts) interrompe o processamento antes das consultas de negócio ao Sankhya e ao VR se faltar a lista, houver um item incompatível ou o JSON for ilegível. Corrija a configuração antes de repetir a sincronização.

**Atenção** ao gravar uma lista vazia. Ela declara explicitamente que não há prestadores e pode levar à remoção de vínculos de tipo 1 na sincronização seguinte. Para recuperar um valor inválido, confirme a lista correta com o responsável.

### Exclusão e troca de código da loja

| Operação | Resultado |
| --- | --- |
| Excluir loja com `ParameterValue.storeId` vinculado | `400`. A FK impede a exclusão. O valor global de uma definição não impede a exclusão de uma loja. |
| Trocar o ID de uma loja | O banco atualiza o vínculo e o [gatilho de renumeração](../references/database/configuration.md#gatilhos-de-parametervalue) acompanha a troca na chave `STORE:<id>`. O ID e o conteúdo do valor são preservados. |
| Trocar o ID com vínculo anterior divergente | `400`. A mudança é desfeita, inclusive os outros campos do cadastro. |
| Trocar o ID quando a chave de destino da mesma definição já existe | `409`. A loja e seus valores ficam intactos. |
| Reutilizar o código de uma loja com registro órfão | A leitura ignora o órfão. Um PATCH na chave ocupada retorna `409`, inclusive ao enviar a máscara. |

Revise os vínculos antes de repetir uma operação recusada. A API não oferece remoção de valores. Gravar o mesmo conteúdo do valor global mantém o vínculo da loja.

### Atualização e registros históricos

Antes de atualizar, confira o backup e as migrations conforme o [guia do banco](../database/README.md#evolução-do-postgresql-da-api). Em ambiente autorizado, esta consulta conta vínculos divergentes sem exibir valores de configuração.

```sql
SELECT count(*) AS vinculos_divergentes
FROM "ParameterValue"
WHERE "tenantKey" IS DISTINCT FROM
      CASE WHEN "storeId" IS NULL THEN 'GLOBAL'
           ELSE 'STORE:' || "storeId"::text END;
```

Se houver divergências, confirme a loja de origem e o valor que deve prevalecer com o responsável pela configuração. A regra antiga podia deixar a chave de uma loja excluída ou renumerada. A atualização preserva essas linhas e a nova API pode passar a usar o valor global ou indicar ausência. O seed considera a chave ocupada. Não reassocie registros apenas porque o código foi reutilizado.

Para identificar registros de loja zero ou negativa, use `SELECT count(*) FROM "ParameterValue" WHERE "storeId" <= 0` em ambiente autorizado. Esses registros permanecem no banco. A API administrativa recusa tais IDs e não converte os valores em globais. Revise esses vínculos antes de renumerar a loja. Se a chave estiver coerente, o gatilho acompanha a troca e o valor volta a ser consultável pelo novo ID positivo.

Revise os consumidores externos antes de atualizar. Substitua a consulta com `storeId=0` pela omissão do campo apenas se a intenção for consultar o global. Mova a loja do PATCH para o corpo. A validação de entrada não requer nova migration. Em uma API anterior, a Web não libera a primeira configuração por loja se o GET devolver `404` sem o código específico.

Aplique a [migration do PDT](../../apps/api/prisma/migrations/20261219110000_preserve_store_parameter_scope/migration.sql) antes da API. Reserve uma janela para a troca da FK. A conta de migration precisa poder alterar a tabela e criar a função e o gatilho. Atualize todas as instâncias antes de retomar edições. Em um retorno ao código anterior, mantenha a FK e o gatilho. A API antiga volta a ler pela chave isolada, portanto revise os vínculos históricos antes de usá-la. [ADR 0016](../adr/0016-parametros-por-loja.md)

## Tipos e escrita

O [DTO do PATCH](../../apps/api/src/config/parameters/dto/update-parameter.dto.ts) exige `value` como texto não vazio. Definições GLOBAL recusam loja, STORE a exigem e BOTH aceita os dois destinos.

| Tipo | Persistência e resposta atuais |
| --- | --- |
| STRING | Preserva texto, sem trim geral |
| INT | Exige [inteiro exato na faixa segura](#precisão-numérica). Grava a forma decimal normalizada e retorna número JavaScript |
| BOOL | Aceita `true`, `false`, `1` ou `0`, sem distinguir caixa e com trim; armazena e retorna **string** `"true"`/`"false"` |
| DECIMAL | A API preserva o texto recebido, inclusive zeros iniciais e finais. O [percentual de Secos](#percentual-de-secos) tem validação própria no PATCH |
| JSON | Exige texto JSON válido; persiste o texto e retorna objeto, array ou escalar, inclusive null |

O upsert atualiza só o valor da chave escolhida. Antes de confirmar a transação, o serviço confere o vínculo da linha gravada. Uma divergência desfaz a escrita e retorna `409`. O envio da máscara também exige vínculo coerente. Repetição sequencial não duplica a linha e gravação global preserva os overrides. O serviço não cria a definição.

### Precisão numérica

O [conversor INT](../../apps/api/src/config/parameters/parameter-integer.ts) aceita inteiros de `-9007199254740991` a `9007199254740991`, inclusive. A API mantém zeros à esquerda, espaços externos, bases numéricas legadas e notação científica como formas de entrada. Por compatibilidade, um texto só com espaços ainda resulta em zero na API. O editor exige a digitação do número.

O PATCH rejeita com `400` valores fora da faixa e frações que se tornariam inteiros ao converter para `Number`. Por exemplo, `1.23e2` grava `123`, enquanto `1.00000000000000001` e `1e-400` preservam a linha anterior. Um INT inválido já armazenado gera o diagnóstico da [tabela de resolução](#resolução-e-ausência). A leitura interna interrompe o processamento sem retornar um valor arredondado ou tentar outra origem.

Antes de atualizar, confira as portas configuradas para [Sankhya](../../apps/api/src/snk-api/snk-api.service.ts) e [SMTP](../../apps/api/src/email/email.service.ts) em ambiente autorizado. A validação genérica de INT independe dos limites específicos de cada consumidor. Atualize a API e a Web antes de editar. O editor anterior pode arredondar o valor antes de enviá-lo. Se uma versão anterior já tiver gravado um número arredondado, confirme o original na fonte antes de corrigi-lo.

Para DECIMAL, o [editor](../../apps/web/src/pages/configuracoes/parameters/services/parameterNumbers.ts) preserva o texto durante a digitação. Aceita ponto ou vírgula decimal e envia ponto, sem separador de milhares. Por exemplo, `001,2300` envia `001.2300`. Clientes diretos podem enviar a forma textual aceita pelo consumidor. A API conserva a grafia recebida.

### Percentual de Secos

O PATCH de `dre.prov_perda_secos` e a [apuração do Resultado Diário](dre-results.md#provisão-de-secos) usam o [mesmo conversor](../../apps/api/src/config/parameters/dry-goods-provision.ts). Informe o percentual sem o sinal de porcentagem. Tanto `2.5` quanto `2,5` indicam 2,5%. Um único separador indica casas decimais. A API também reconhece sinal, espaços externos e notação científica. A regra mantém os cálculos em `Number` e não impõe uma faixa comercial nova.

O PATCH devolve `400` e preserva a linha anterior se houver agrupamento de milhares, caracteres extras, número não finito ou percentual não nulo que se converta em zero. Os demais códigos DECIMAL mantêm o contrato textual. A listagem e o GET continuam exibindo o texto histórico para correção.

**Antes de atualizar**, confira o percentual com o responsável pelo fechamento. A versão anterior lia apenas o trecho antes da vírgula ou de um sufixo. Confirme a intenção de valores ambíguos como `1,000` e use ponto durante a troca das instâncias da API. Compare uma competência aberta em homologação antes de confirmar o fechamento. [H-03](../human-actions.md#h-03)

## Segredos e falhas

O [serviço de parâmetros](../../apps/api/src/config/parameters/parameters.service.ts) mantém a lista de códigos exatos em `SECRET_PARAMETER_CODES`. O OpenAPI usa a mesma lista. A listagem, o GET individual e a resposta do PATCH retornam `********` para um segredo não vazio e `""` para texto vazio. A ausência de valor continua seguindo a [regra de resolução](#resolução-e-ausência).

| Integração | Códigos protegidos nas três operações |
| --- | --- |
| [SMTP](../../apps/api/src/email/email.service.ts) | `SMTP_PASSWORD` |
| [Clima do Display](display-weather.md) | `WEATHER_API_KEY` |
| [Sankhya](sankhya-query.md) | `sankhya.password`, `sankhya.client_secret`, `sankhya.x-token` |
| [Backup no Drive](../operations/backup-restore.md) | `backup.gdrive.client_secret`, `backup.gdrive.refresh_token` |

No PATCH, enviar a máscara com ou sem espaços externos preserva o registro **do destino escolhido**. Sem registro próprio o resultado é `400`, mesmo que a loja herde o global. Um vínculo divergente continua retornando `409`. Para trocar o segredo, envie o novo texto. O PATCH administrativo não permite apagar o registro. Outros códigos, inclusive os identificadores de cliente e o usuário Sankhya, mantêm a leitura normal.

Somente os consumidores internos que precisam do valor original usam `getRawEffectiveByCode`. O controller de parâmetros não expõe essa leitura. A [configuração específica do Drive](../../apps/api/src/config/code-jobs/code-jobs.service.ts) mantém os indicadores e as prévias parciais para identificar a conta configurada. A troca OAuth consulta o token atualizado na próxima operação.

Antes de atualizar, confira se clientes externos usam os GETs administrativos para obter credenciais. Os cinco códigos do Sankhya e do Drive passam a retornar a máscara. Atualize todas as instâncias da API antes de retomar edições e recarregue a Web. Uma API anterior pode devolver o texto real ou gravar a máscara como valor. Se houver histórico de exposição, avalie a rotação com o responsável pela integração.

A proteção cobre as respostas descritas aqui. A coluna continua classificada como `RESTRICTED`. Trate o banco e as cópias de segurança como sensíveis. Novos códigos e campos dentro de JSON exigem revisão explícita. Não copie valores de parâmetros, tokens ou respostas reais para documentação, testes ou logs.

JWT ausente, inválido ou inativo recebe `401`. Falta de concessão ativa recebe `403`. Código ou valor efetivo inexistente recebe `404`. Corpo inválido, JSON enviado com erro de sintaxe, escopo incompatível, máscara sem registro e loja inexistente recebem `400`. Uma gravação recusada pelo PostgreSQL mantém o valor anterior e permite nova tentativa explícita após remover a causa.

## Edição e recuperação na Web

A [página](../../apps/web/src/pages/configuracoes/parameters/ParametersPage.tsx) carrega a lista sem loja. Cada linha da [tabela](../../apps/web/src/pages/configuracoes/parameters/components/ParametersTable.tsx) seleciona sua própria loja e mantém um rascunho por código e destino. Em BOTH, limpar a seleção permite editar o global. Em STORE, selecione a loja antes de editar.

- A origem mostra de onde veio o valor. Se a loja selecionada ainda herda o global, salvar uma alteração cria um valor próprio daquela loja. Em INT, digitar `007.00` quando o valor herdado é `7` mantém a herança.
- Para trocar uma credencial configurada, confira o destino e clique em **Alterar segredo**. O campo começa vazio e recusa a máscara. **Cancelar alteração** descarta apenas a edição daquele destino. A confirmação volta a exibir a máscara. A [proteção visual](../../apps/web/src/pages/configuracoes/parameters/services/parameterSecrets.ts) também reconhece nomes legados sugestivos. A cobertura da API segue a lista de [segredos](#segredos-e-falhas).
- Quando a API confirma que a definição ainda não tem valor, o campo fica disponível para a primeira configuração. Para gravar o primeiro `false`, ligue e desligue a opção antes de salvar. Se a leitura falhar por outro motivo, use **Recarregar** na linha para repetir somente a consulta.
- Para [JSON inválido](#json-inválido) ou [INT inválido](#precisão-numérica), confira a origem e selecione **Substituir JSON** ou **Substituir inteiro** no destino correto. O editor começa vazio. **Cancelar substituição** descarta só esse rascunho. Se o erro vier do global e houver uma loja selecionada, definir um valor para a loja cria um registro próprio ao salvar. Para corrigir o global de uma definição BOTH, limpe a seleção de loja. Vínculos legados fora do escopo de escrita exigem revisão separada.
- O editor JSON aceita objetos, listas e escalares. Use aspas para texto, inclusive `"false"`. O literal `null` grava um valor. O campo vazio não apaga o registro.
- A tela guarda rascunhos numéricos e JSON incompletos por destino e identifica as pendências no cabeçalho. A gravação ignora esses textos, inclusive quando a busca os oculta.
- **Salvar alterações** inclui rascunhos válidos de outras lojas e grupos, inclusive os ocultos pela busca. Cada destino é gravado separadamente. Se parte falhar, confira as linhas com erro. Ao salvar novamente, a tela envia somente as diferenças pendentes.
- Uma gravação global confirmada atualiza os valores herdados na tela, inclusive quando uma resposta anterior chega atrasada. Valores próprios e rascunhos editados permanecem separados. Reabrir a página descarta rascunhos locais e consulta novamente o servidor.

Os [testes de contrato e de navegador](../testing.md#parâmetros-da-aplicação) usam dados sintéticos e PostgreSQL descartável. Não acessam provedores de e-mail, clima ou ERP, configurações reais ou aparelhos. [Evidência anterior à proteção dos vínculos](../validation/2026-11-18-parameters.md)
