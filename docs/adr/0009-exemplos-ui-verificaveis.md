# ADR 0009 — Derivar exemplos UI de consumidores tipados e testados

**Estado** Aceita

**Data** 2026-11-13

## Contexto

O catálogo documenta componentes existentes, mas os poucos exemplos em `code` eram trechos com callbacks não definidos. Eles não falhavam quando uma prop ou dependência de contexto mudava. O PDT já possui TypeScript, React, MUI e Puppeteer; não é necessário criar portal ou adotar outro framework para verificar esses consumidores.

## Decisão

Permitir `source`/`export` em `components.docs.json`, apontando para `test/components/*.example.tsx` do mesmo app. A primeira entrega habilita o formato somente para Web. O gerador confere caminho, ausência de symlinks, sintaxe, export e import do componente proprietário e apresenta a fonte normalizada em Markdown. Não avalia metadados nem executa JSX. Preservar `code` como trecho estático, sem alegar validação de tipos.

Começar por seis componentes Web: botão, input, select, diálogo, loader e tabela. Os exemplos mantêm dados e estado sintéticos, são checados em tsconfig próprio sem emissão e entram explicitamente em um host de teste fora de `src`. Puppeteer verifica estados/interações com componentes e CSS reais, nomes acessíveis, teclado e viewport; páginas e requests são isolados por cenário. Usar os mesmos comandos locais nos perfis Web/integração existentes.

Manter esbuild 0.25.6, já direto na Web, e declarar Puppeteer 24.0.0 como dependência direta de desenvolvimento da Web, reutilizando a versão já presente no lockfile pela API. O novo runner não depende de um caminho em `apps/api/node_modules`. Não alterar dependências de runtime, frameworks ou versões transitivas.

## Consequências

Props inválidas deixam de passar silenciosamente nesses exemplos. O Markdown deixa de manter uma segunda cópia do código e continua legível sem servidor. Os exemplos não entram nas rotas do produto nem fazem consultas à API. A cobertura inicial é delimitada; não certifica acessibilidade completa ou clientes nativos.

Um portal, Storybook ou substituição dos componentes existentes acrescentaria escopo e manutenção sem ser necessário para essa prova. Portal e acesso permanecem na H-02, sem publicação nesta entrega. A decisão amplia o [ADR 0006](0006-documentacao-viva-e-catalogos.md), mantendo as ferramentas e os princípios Orion na revisão já adotada.

[Catálogo e manutenção](../components/README.md) · [Plano](../implementation-plan.md)

Referência: [política de componentes Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/web-components.md).
