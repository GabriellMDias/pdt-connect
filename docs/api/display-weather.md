# Clima no PDT Display

`GET /api/displays/weather` consulta as condições atuais da cidade configurada no Display lógico associado à credencial Bearer da TV. O guard autentica o aparelho e o serviço confere no PostgreSQL se ele ainda está vinculado ao mesmo Display, com a mesma versão de credencial. Parâmetros de URL como cidade, loja ou ID de outra tela são ignorados. [OpenAPI do dispositivo](../references/api/display-device.openapi.json) · [Pareamento](display-pairing.md) · [Configuração](display-configuration.md)

## Resposta e cache da API

Em caso de sucesso, o HTTP `200` contém estes campos.

| Campo | Significado |
| --- | --- |
| `locationKey` | UF em maiúsculas e código IBGE do município, como `SP:3550308`. É a chave do cache. |
| `requestedLocation` | `city`, `state` e `cityCode` configurados para a tela vinculada. |
| `weather` | Cidade e região devolvidas pelo provedor, temperatura em Celsius, condição textual, código inteiro, indicador `isDay` e horários `observedAt` e `fetchedAt`. |
| `source` | `PROVIDER`, `CACHE` ou `STALE_CACHE`. |
| `serverTime` | Horário ISO da resposta da API. |

`observedAt` é o horário da observação retornado pelo provedor. `fetchedAt` indica quando a API obteve aquela observação. Ao retornar cache, os dois horários originais são preservados. Cada processo da API mantém seu próprio cache em memória. TVs da mesma UF e código IBGE compartilham o dado e consultas em andamento para essa chave. Uma mudança de município na configuração passa a usar a chave da nova localização. [Serviço](../../apps/api/src/display-weather/display-weather.service.ts)

| Configuração da API | Padrão | Efeito |
| --- | --- | --- |
| `DISPLAY_WEATHER_CACHE_TTL_SECONDS` | `900` | Até esta idade de `fetchedAt`, inclusive, usa `CACHE` sem consultar o provedor. |
| `DISPLAY_WEATHER_STALE_SECONDS` | `7200` | Depois do TTL, tenta atualizar. Se a tentativa falhar e o dado ainda estiver dentro deste prazo, retorna `STALE_CACHE`. |
| `DISPLAY_WEATHER_HTTP_TIMEOUT_MS` | `8000` | Prazo de cada consulta HTTP ao provedor. |

## Configuração e falhas

A API carrega o parâmetro global `WEATHER_API_KEY` internamente a cada tentativa ao provedor. A leitura administrativa do parâmetro exibe uma máscara. O cliente recebe somente os campos normalizados da observação. A consulta ao provedor usa cidade, UF, país e idioma português. [Provedor](../../apps/api/src/display-weather/weatherapi.provider.ts) · [Parâmetros](../../apps/api/src/config/parameters/parameters.service.ts)

| HTTP | Código | Condição |
| --- | --- | --- |
| `400` | `display_weather_location_missing` | A tela vinculada está sem cidade, código IBGE ou UF. |
| `401` | `display_credential_missing` ou `display_credential_invalid` | Bearer ausente ou credencial inválida, revogada ou de operador. |
| `502` | `weather_location_not_found`, `weather_provider_invalid_response` ou `weather_provider_request_failed` | Localização recusada, resposta malformada ou outro erro HTTP do provedor. |
| `503` | `weather_api_key_missing`, `weather_api_key_invalid`, `weather_provider_rate_limited` ou `weather_provider_unavailable` | Chave ausente ou inválida, limite de consultas ou interrupção da comunicação. |
| `504` | `weather_provider_timeout` | A consulta HTTP ao provedor excedeu o prazo. |

Uma falha durante a atualização pode resultar em `200 STALE_CACHE` conforme a janela de contingência. Sem uma observação aproveitável para a mesma localização, a API devolve o erro correspondente. A validação de credencial e localização ocorre antes do acesso ao cache. [Configuração do serviço](../../apps/api/src/display-weather/display-weather.config.ts)

## Consumo na TV

O cliente valida a resposta JSON. O hook usa `locationKey` para aceitar somente o clima da configuração atual e guarda a observação com o ID da tela. Ao mudar a tela ou a cidade, o cache local anterior deixa de ser aproveitado. O aplicativo usa a idade de `observedAt` para ocultar o clima depois de duas horas, inclusive se a API ainda devolver a observação em sua janela de contingência. Uma falha de consulta conserva a observação local elegível. O intervalo de consulta e de nova tentativa é de 15 minutos. [Cliente HTTP](../../apps/pdt-display/src/display/display-api.ts) · [Consulta e persistência](../../apps/pdt-display/src/weather/use-display-weather.ts) · [Validade local](../../apps/pdt-display/src/weather/display-weather.ts)

`pnpm test:contracts` usa o PostgreSQL descartável, a API e o cliente real da TV. O provedor simulado em loopback verifica transporte, timeout e tradução de falhas. A checagem da idade no cliente exercita a função usada pelo hook. A apresentação e o armazenamento em Android TV seguem a homologação em aparelho. [Evidência](../validation/2026-11-16-display-weather.md) · [H-03](../human-actions.md#h-03)
