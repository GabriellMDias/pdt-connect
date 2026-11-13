# Arquitetura e princípios

## Aplicações e infraestrutura

| Área | Implementação e fronteira |
| --- | --- |
| API | [`main.ts`](../apps/api/src/main.ts) monta NestJS com prefixo `/api`, validação de DTOs e Swagger protegido em `/api-docs`. [`app.module.ts`](../apps/api/src/app.module.ts) compõe módulos de negócio, autenticação, integrações, configuração, jobs e entrega estática da Web. |
| Web | [`src/routes/`](../apps/web/src/routes) organiza a navegação com React Router. Páginas e features consomem `/api` na mesma origem. [`vite.config.ts`](../apps/web/vite.config.ts) configura o proxy local. Material UI, tema e componentes da Web preservam a identidade do produto. |
| PDT Mobile | [`app/`](../apps/mobile/app) contém rotas Expo Router. [`src/database/`](../apps/mobile/src/database) mantém SQLite, migrations e repositories. As features reutilizam a outbox e a API de sincronização, com suporte do módulo nativo Android para execução em segundo plano. |
| PDT Display | [`App.tsx`](../apps/pdt-display/App.tsx) usa Expo com React Native TV. A TV vincula-se por código, autentica-se como dispositivo e consome configuração, mídia, preços e atualizações pela API. [`src/`](../apps/pdt-display/src) mantém conexão, cache, player e atualização. O app mantém configuração e módulos nativos próprios; as dependências usam o lockfile compartilhado do workspace. |
| Infraestrutura | [`api.Dockerfile`](../infra/docker/api.Dockerfile) usa Node 20 e inclui o build Web na imagem da API. [`docker-compose.yml`](../infra/docker/docker-compose.yml) executa API e PostgreSQL 16, com persistência do banco e dos arquivos e montagem da chave de backup. A imagem aplica migrations e seed antes de iniciar a API. |

Os clientes se integram pelos contratos HTTP da API. Para distribuição, Mobile e Display têm APKs próprias e seguem os [guias de release](catalog.md#operação-e-releases). A administração e a publicação de APKs usam a Web e a API.

## Dados e integrações

- O PostgreSQL do PDT Connect, acessado pelo Prisma via `DATABASE_URL`, guarda a configuração e os dados próprios da aplicação. Alterações físicas seguem [schema e migrations](../apps/api/prisma). Os [seeds](../apps/api/prisma/seed) também são parte do comportamento de inicialização da imagem.
- O VRMaster é uma integração PostgreSQL externa. Os fluxos operacionais autorizados já gravam nele pelos serviços existentes. Confirme o destino e o escopo antes de editar esses fluxos. Reports, Dashboards e introspecção têm requisitos de leitura e limites documentados nos [guias de dados](catalog.md#dados-e-integrações).
- Sankhya e IA-MNS entram pelos módulos de integração da API. Preserve os contratos e a separação entre as credenciais dos consumidores e as de usuário ou dispositivo. Consulte o [contrato de identidade](integrations/identity.md).
- O SQLite do Mobile sustenta a operação offline, inclusive lançamentos pendentes. O armazenamento local do Display preserva a reprodução e a última configuração válida durante indisponibilidades. Considere clientes em versões diferentes, credenciais revogadas e reenvio após falhas ao evoluir os contratos.
- O [Dicionário de Dados](database/data-dictionary.md) combina metadados de origem com curadoria persistida para uso no produto. O [guia de armazenamento](operations/storage.md) e o [guia de backup](operations/backup-restore.md) definem o tratamento dos arquivos e o alcance da recuperação.

## Princípios para mudanças

Avalie tecnologias pelo benefício para o produto e pelas evidências de compatibilidade. Separe a modernização de mudanças funcionais e registre impactos no desenvolvimento, nos builds e na implantação. [Estratégia e workspace](adr/0005-modernizar-com-compatibilidade-e-adotar-pnpm.md)

1. **Parta do sistema em uso.** Entregue mudanças pequenas e verificáveis no módulo dono da regra. Reutilize abstrações com responsabilidade em comum e mantenha as fronteiras dos quatro apps.
2. **Trate contratos e dados como compatibilidade de produção.** Considere versão anterior de cliente, banco já migrado, permissões e rollout. Planeje recuperação antes de mudar etapas irreversíveis.
3. **Torne efeitos e falhas verificáveis.** Identifique gravações externas, transações, reenvios e concorrência. Exercite os estados afetados e mantenha diagnósticos sem dados sensíveis.
4. **Mantenha uma fonte por assunto.** Derive informação estrutural dos contratos e schemas existentes. Use guias para explicar uso e operação, e ADRs para preservar o motivo de decisões duradouras.
5. **Use os mecanismos atuais de validação.** Relacione a evidência ao que mudou. O [plano](implementation-plan.md) acompanha automação e práticas futuras.

Esses princípios adaptam as [práticas de arquitetura do Orion](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/principles.md).
