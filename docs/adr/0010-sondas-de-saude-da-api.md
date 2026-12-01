# ADR 0010 — Separar as sondas de saúde da API

**Estado** Proposta

**Data** 2026-11-13

## Contexto

O Compose verifica o PostgreSQL antes de iniciar a API. A API também tem sinais próprios de backup e de dispositivos. Falta um contrato HTTP simples para distinguir um processo que responde de uma falha de conexão com o banco principal.

## Decisão

Expor `live` e `ready` sob `/api/health`. `live` depende do listener. `ready` verifica o PostgreSQL principal pela conexão Prisma usada pela API, com uma consulta constante, prazo curto de resposta e uma única consulta em curso. Respostas públicas têm somente o estado. As duas rotas ficam fora do lock de backup para permitir diagnóstico durante a manutenção. O pool de coordenação trata perdas de conexões ociosas com uma mensagem fixa.

## Consequências

O sinal permite verificar a API localmente sem gravar dados e sem consultar serviços externos. A conectividade de outros domínios e a homologação de implantação continuam com seus respectivos procedimentos. Frequência, alertas e reação automática pertencem à configuração operacional de cada ambiente.

[Contrato e diagnóstico](../operations/api-health.md) · [Estratégia de sondas do Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/reliability/health-checks.md)
