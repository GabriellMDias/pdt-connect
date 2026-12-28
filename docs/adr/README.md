# Decisões arquiteturais

| ADR | Decisão |
| --- | --- |
| [0001](0001-adocao-incremental-orion.md) | Adotar práticas Orion incrementalmente |
| [0002](0002-fronteiras-e-entrega-das-aplicacoes.md) | Manter as fronteiras e a entrega dos quatro apps |
| [0003](0003-compatibilidade-de-dados-e-clientes.md) | Evoluir dados e clientes com compatibilidade |
| [0004](0004-fontes-canonicas-da-documentacao.md) | Manter fontes canônicas de documentação e instruções |
| [0005](0005-modernizar-com-compatibilidade-e-adotar-pnpm.md) | Modernizar com compatibilidade e adotar pnpm |
| [0006](0006-documentacao-viva-e-catalogos.md) | Consolidar documentação e gerar catálogos verificáveis |
| [0007](0007-contratos-http-e-testes-descartaveis.md) | Validar contratos HTTP em infraestrutura descartável |
| [0008](0008-validacao-canonica-e-ci.md) | Executar validação canônica localmente e na CI |
| [0009](0009-exemplos-ui-verificaveis.md) | Derivar exemplos UI de consumidores tipados e testados |
| [0010](0010-sondas-de-saude-da-api.md) | Separar resposta do processo e acesso ao PostgreSQL principal |
| [0011](0011-portal-local-de-documentacao.md) | Servir a documentação no desenvolvimento Web e isolá-la do build do produto |
| [0012](0012-recibos-de-rateio-sankhya.md) | Retomar importações Sankhya pelo recibo da cópia no VRMaster |
| [0013](0013-recibos-de-criacao-manual-de-rateio.md) | Identificar tentativas de criação manual de tipos de rateio |
| [0014](0014-aviso-pendente-de-rateio.md) | Recuperar o aviso de criação manual de rateio |
| [0015](0015-preservar-escopo-na-exclusao-de-loja.md) | Preservar o escopo das permissões na exclusão de loja |
| [0016](0016-parametros-por-loja.md) | Preservar o vínculo dos parâmetros por loja |
| [0017](0017-lotes-de-permissoes.md) | Exigir intenção explícita e ordenar lotes de permissões por usuário e escopo |
| [0018](0018-cadastro-de-permissoes.md) | Cadastrar apenas permissões ausentes ao iniciar a API |

Use um ADR quando a escolha tiver efeito duradouro em fronteiras, dados, contratos, segurança, dependências ou operação. Procure decisões relacionadas, use o próximo número e registre título, data, estado, contexto, decisão e consequências. Inclua alternativas quando ajudarem a explicar a escolha.

Apresente novas decisões como **Proposta** e registre **Aceita** após revisão. Para substituir uma decisão aceita, preserve seu conteúdo, marque-a como **Substituída** e vincule os dois registros. Os registros iniciais documentam o que já existe e as escolhas desta adoção. A data indica quando a decisão foi registrada aqui.

O [mapa de arquitetura](../architecture.md) descreve a implementação vigente. O [plano](../implementation-plan.md) acompanha a execução.
