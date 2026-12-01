# Consolidação da fundação — 2026-11-16

Rodada a partir de `3f99bd5`, diretamente na `main`, em Windows com Node 24.13.0 e pnpm 10.34.9. Os testes do portal passam a integrar o perfil canônico de integração. O teste de build inspeciona o artefato padrão e exercita a rejeição de imports do portal, do schema gerado e dos exemplos sintéticos.

| Verificação | Resultado local |
| --- | --- |
| `pnpm install --frozen-lockfile` | Aprovada para os cinco projetos do workspace, com resolução congelada |
| `pnpm validate` | Aprovada em 1.142 segundos para foundation, API, Web, Mobile, Display e integração |
| API | 127 suítes e 879 testes unitários, seis testes do generator e 56 testes HTTP aprovados |
| Web | Build, tipos dos exemplos e 108 testes locais aprovados |
| Mobile | Typecheck, lint, 215 testes e nove testes dos scripts Android aprovados |
| Display | Typecheck, 106 testes, quatro cenários de continuidade em disco e três testes de release aprovados |
| Integração | 24 cenários PostgreSQL Mobile, recuperação de backup, upgrade desde `v1.1.2`, paridade física de 125 tabelas e 1.362 colunas e jornadas de navegador aprovados |
| Portal | Cinco cenários de navegador e três cenários de isolamento do build aprovados |
| `pnpm validate:node20-build` | Builds API/Web aprovados em 286 segundos sob Node 20.20.2 |

Os perfis identificaram 30 avisos de lint da API, um aviso de hook na Web e o aviso de tamanho de chunks do Vite. Esses avisos já existiam na base. A execução completa aprovou todos os checks, com as regras de falha preservadas.

A prova usa o checkout local e as fixtures descartáveis do repositório. Os contêineres PostgreSQL dos testes foram encerrados ao final. Os procedimentos de build e os testes dos scripts Android cobrem suas fronteiras próprias. A homologação com APK instalado, coletor e TV segue a H-03. A execução remota da CI e a política de checks seguem a H-01. A ampliação de acesso ao portal segue a H-02.

[Plano](../implementation-plan.md) · [Validação canônica](../ci.md) · [Ações humanas](../human-actions.md)
