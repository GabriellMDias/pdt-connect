# Fluxo de Caixa Real — 2026-12-18

Validação local na `main`, a partir de `0e648a7`, com Node 24.13.0 e pnpm 10.34.9. [Guia e comandos de reprodução](../api/fluxo-real.md#validação-local) · [Base sintética](../../apps/api/test/support/fluxo-real.sql) · [Contrato HTTP](../../apps/api/test/fluxo-real.http.cjs) · [Jornada no navegador](../../apps/web/test/fluxo-real-journey.cjs)

## Conferência dos valores sintéticos

A loja 1 da fixture, de 10 a 13 de maio de 2025, combina uma posição provisória de R$ 1.100,25 com outra de −R$ 100,25. Uma posição na data inicial e uma conta desabilitada ficam fora da abertura.

| Data | Abertura | Recebimentos | Fornecedores | Adiantamentos | Fechamento |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10/05 | 1.000,00 | 0,00 | 0,00 | 150,00 | 850,00 |
| 11/05 | 850,00 | 0,00 | 0,00 | 0,00 | 850,00 |
| 12/05 | 850,00 | 344,55 | 200,00 | 0,00 | 994,55 |
| 13/05 | 994,55 | 725,00 | 0,00 | 0,00 | 1.719,55 |

- O adiantamento entra como saída na data do pagamento. O uso em parcelas e a inutilização alteram o valor disponível. A parcela de 12/05 soma R$ 410,00 com acréscimos e deduz R$ 210,00. Uma parcela integralmente compensada em 13/05 gera saída zero.
- As nove origens somam R$ 1.428,05 de líquido VR. O fluxo desconta R$ 300,00 encaminhados ao caixa, R$ 50,00 compensados com fornecedor e R$ 8,50 de taxas. Os R$ 1.069,55 considerados, menos R$ 350,00 pagos, produzem a variação de R$ 719,55.
- A jornada abre as contas, alterna o gráfico, detalha o pagamento, isola adiantamentos e busca uma baixa de convênio. A planilha de resumo mantém os valores numéricos e o aviso de posição provisória. O PDF contém o fechamento. A planilha da busca contém só a linha filtrada, de R$ 100,05, e o total correspondente.
- A retirada temporária de leitura da tabela de bancos do ERP sintético produz erro e limpa os resultados. A nova consulta após restaurar a leitura volta a exibir o fechamento. A jornada verifica também a abertura dos lançamentos em tema escuro com largura de 390 pixels.

## Cobertura e limites

O ensaio usa duas bases PostgreSQL 16 descartáveis, autenticação real, permissões por loja e leitura do ERP com uma role restrita. Os testes HTTP também cobrem loja inativa, concessão parcial ou inativa, intervalo inválido, adiantamento posterior à parcela, contratos sem loja, cancelamentos, baixas parciais, vínculos ambíguos e posições ausentes. O teste unitário inclui saldo negativo, zero, ano bissexto e movimentos fora da seleção.

| Verificação | Resultado local |
| --- | --- |
| `pnpm validate:api` | Build, lint sem erros, 882 testes Jest e seis testes do gerador aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos e 112 testes aprovados |
| `pnpm validate:foundation` | 118 artefatos, links, 11 testes de documentação e sete de política aprovados |
| OpenAPI e HTTP do Fluxo de Caixa Real | Um teste OpenAPI, oito cenários HTTP e o agrupador aprovados |
| `pnpm test:contracts` | Na repetição completa, 28 testes OpenAPI e 292 testes HTTP aprovados, sem testes ignorados |
| `pnpm test:journey:fluxo-real` | Jornada aprovada com a página e o CSS do produto, moldura de navegação isolada e API em loopback |

O primeiro lint Web apontou um componente sem export no arquivo de montagem da jornada. A correção passou na repetição do perfil. Na primeira execução dos contratos, o PostgreSQL descartável de configuração do Display excedeu o tempo de inicialização. O cenário passou na repetição isolada.

Uma verificação adicional do build Web em Chrome mostrou a rota no menu autorizado, ocultou a tela para o perfil sem acesso, consultou duas lojas e exibiu a ausência de saldo em uma terceira. O servidor de testes forneceu os módulos necessários ao fluxo. Notificações e menus dinâmicos de relatórios estavam fora da montagem.

A prova local não publica a aplicação nem altera o catálogo de permissões de uma instalação. A homologação financeira deve comparar a abertura e as baixas com a mesma posição do VRMaster, em especial para conciliações pendentes, contratos e lojas de baixa diferentes da loja do título.
