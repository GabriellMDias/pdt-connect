import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const projectRoot = process.cwd();
const fix = process.argv.includes('--fix');
const roots = ['app', 'src/components', 'src/features', 'modules'];
const supportedExtensions = new Set(['.ts', '.tsx', '.kt']);

const replacements = [
  ['Configuracoes', 'Configurações'], ['Configuracao', 'Configuração'],
  ['configuracoes', 'configurações'], ['configuracao', 'configuração'],
  ['Transmissoes', 'Transmissões'], ['Transmissao', 'Transmissão'],
  ['transmissoes', 'transmissões'], ['transmissao', 'transmissão'],
  ['Sincronizacoes', 'Sincronizações'], ['Sincronizacao', 'Sincronização'],
  ['sincronizacoes', 'sincronizações'], ['sincronizacao', 'sincronização'],
  ['Producoes', 'Produções'], ['Producao', 'Produção'],
  ['producoes', 'produções'], ['producao', 'produção'],
  ['Descricoes', 'Descrições'], ['Descricao', 'Descrição'],
  ['descricoes', 'descrições'], ['descricao', 'descrição'],
  ['Operacoes', 'Operações'], ['Operacao', 'Operação'],
  ['operacoes', 'operações'], ['operacao', 'operação'],
  ['Permissoes', 'Permissões'], ['Permissao', 'Permissão'],
  ['permissoes', 'permissões'], ['permissao', 'permissão'],
  ['Usuarios', 'Usuários'], ['Usuario', 'Usuário'],
  ['usuarios', 'usuários'], ['usuario', 'usuário'],
  ['Codigos', 'Códigos'], ['Codigo', 'Código'], ['codigos', 'códigos'], ['codigo', 'código'],
  ['Numeros', 'Números'], ['Numero', 'Número'], ['numeros', 'números'], ['numero', 'número'],
  ['Situacoes', 'Situações'], ['Situacao', 'Situação'],
  ['situacoes', 'situações'], ['situacao', 'situação'],
  ['Conexoes', 'Conexões'], ['Conexao', 'Conexão'], ['conexoes', 'conexões'], ['conexao', 'conexão'],
  ['Atualizacoes', 'Atualizações'], ['Atualizacao', 'Atualização'],
  ['atualizacoes', 'atualizações'], ['atualizacao', 'atualização'],
  ['Selecoes', 'Seleções'], ['Selecao', 'Seleção'], ['selecoes', 'seleções'], ['selecao', 'seleção'],
  ['Confirmacoes', 'Confirmações'], ['Confirmacao', 'Confirmação'],
  ['confirmacoes', 'confirmações'], ['confirmacao', 'confirmação'],
  ['Possivel', 'Possível'], ['possivel', 'possível'],
  ['Invalidos', 'Inválidos'], ['Invalidas', 'Inválidas'], ['Invalido', 'Inválido'], ['Invalida', 'Inválida'],
  ['invalidos', 'inválidos'], ['invalidas', 'inválidas'], ['invalido', 'inválido'], ['invalida', 'inválida'],
  ['Obrigatorios', 'Obrigatórios'], ['Obrigatorias', 'Obrigatórias'], ['Obrigatorio', 'Obrigatório'], ['Obrigatoria', 'Obrigatória'],
  ['obrigatorios', 'obrigatórios'], ['obrigatorias', 'obrigatórias'], ['obrigatorio', 'obrigatório'], ['obrigatoria', 'obrigatória'],
  ['Historicos', 'Históricos'], ['Historicas', 'Históricas'], ['Historico', 'Histórico'], ['Historica', 'Histórica'],
  ['historicos', 'históricos'], ['historicas', 'históricas'], ['historico', 'histórico'], ['historica', 'histórica'],
  ['Relatorios', 'Relatórios'], ['Relatorio', 'Relatório'], ['relatorios', 'relatórios'], ['relatorio', 'relatório'],
  ['Periodos', 'Períodos'], ['Periodo', 'Período'], ['periodos', 'períodos'], ['periodo', 'período'],
  ['Inicios', 'Inícios'], ['Inicio', 'Início'], ['inicios', 'inícios'], ['inicio', 'início'],
  ['Conclusoes', 'Conclusões'], ['Conclusao', 'Conclusão'], ['conclusoes', 'conclusões'], ['conclusao', 'conclusão'],
  ['Execucoes', 'Execuções'], ['Execucao', 'Execução'], ['execucoes', 'execuções'], ['execucao', 'execução'],
  ['Informacoes', 'Informações'], ['Informacao', 'Informação'], ['informacoes', 'informações'], ['informacao', 'informação'],
  ['Observacoes', 'Observações'], ['Observacao', 'Observação'], ['observacoes', 'observações'], ['observacao', 'observação'],
  ['Opcoes', 'Opções'], ['Opcao', 'Opção'], ['opcoes', 'opções'], ['opcao', 'opção'],
  ['Acoes', 'Ações'], ['Acao', 'Ação'], ['acoes', 'ações'], ['acao', 'ação'],
  ['Exclusao', 'Exclusão'], ['exclusao', 'exclusão'], ['Edicao', 'Edição'], ['edicao', 'edição'],
  ['Inclusao', 'Inclusão'], ['inclusao', 'inclusão'], ['Alteracoes', 'Alterações'], ['Alteracao', 'Alteração'],
  ['alteracoes', 'alterações'], ['alteracao', 'alteração'],
  ['Ultimos', 'Últimos'], ['Ultimas', 'Últimas'], ['Ultimo', 'Último'], ['Ultima', 'Última'],
  ['ultimos', 'últimos'], ['ultimas', 'últimas'], ['ultimo', 'último'], ['ultima', 'última'],
  ['Catalogos', 'Catálogos'], ['Catalogo', 'Catálogo'], ['catalogos', 'catálogos'], ['catalogo', 'catálogo'],
  ['Lancamentos', 'Lançamentos'], ['Lancamento', 'Lançamento'], ['lancamentos', 'lançamentos'], ['lancamento', 'lançamento'],
  ['Balancos', 'Balanços'], ['Balanco', 'Balanço'], ['balancos', 'balanços'], ['balanco', 'balanço'],
  ['Cameras', 'Câmeras'], ['Camera', 'Câmera'], ['cameras', 'câmeras'], ['camera', 'câmera'],
  ['Sessoes', 'Sessões'], ['Sessao', 'Sessão'], ['sessoes', 'sessões'], ['sessao', 'sessão'],
  ['Versoes', 'Versões'], ['Versao', 'Versão'], ['versoes', 'versões'], ['versao', 'versão'],
  ['Extensoes', 'Extensões'], ['Extensao', 'Extensão'], ['extensoes', 'extensões'], ['extensao', 'extensão'],
  ['Diretorios', 'Diretórios'], ['Diretorio', 'Diretório'], ['diretorios', 'diretórios'], ['diretorio', 'diretório'],
  ['Instalacoes', 'Instalações'], ['Instalacao', 'Instalação'], ['instalacoes', 'instalações'], ['instalacao', 'instalação'],
  ['Anotacoes', 'Anotações'], ['Anotacao', 'Anotação'], ['anotacoes', 'anotações'], ['anotacao', 'anotação'],
  ['Disponiveis', 'Disponíveis'], ['Disponivel', 'Disponível'], ['disponiveis', 'disponíveis'], ['disponivel', 'disponível'],
  ['Proximos', 'Próximos'], ['Proximas', 'Próximas'], ['Proximo', 'Próximo'], ['Proxima', 'Próxima'],
  ['proximos', 'próximos'], ['proximas', 'próximas'], ['proximo', 'próximo'], ['proxima', 'próxima'],
  ['Pendencias', 'Pendências'], ['Pendencia', 'Pendência'], ['pendencias', 'pendências'], ['pendencia', 'pendência'],
  ['Autenticacao', 'Autenticação'], ['autenticacao', 'autenticação'],
  ['Reautorizacao', 'Reautorização'], ['reautorizacao', 'reautorização'],
  ['Liberacao', 'Liberação'], ['liberacao', 'liberação'], ['Seguranca', 'Segurança'], ['seguranca', 'segurança'],
  ['Paginas', 'Páginas'], ['Pagina', 'Página'], ['paginas', 'páginas'], ['pagina', 'página'],
  ['Duracao', 'Duração'], ['duracao', 'duração'], ['Navegacao', 'Navegação'], ['navegacao', 'navegação'],
  ['Necessarios', 'Necessários'], ['Necessarias', 'Necessárias'], ['Necessario', 'Necessário'], ['Necessaria', 'Necessária'],
  ['necessarios', 'necessários'], ['necessarias', 'necessárias'], ['necessario', 'necessário'], ['necessaria', 'necessária'],
  ['Indisponivel', 'Indisponível'], ['indisponivel', 'indisponível'],
  ['Indisponiveis', 'Indisponíveis'], ['indisponiveis', 'indisponíveis'],
  ['Implementacoes', 'Implementações'], ['Implementacao', 'Implementação'], ['implementacoes', 'implementações'], ['implementacao', 'implementação'],
  ['Cotacoes', 'Cotações'], ['Cotacao', 'Cotação'], ['cotacoes', 'cotações'], ['cotacao', 'cotação'],
  ['Bonificacoes', 'Bonificações'], ['Bonificacao', 'Bonificação'], ['bonificacoes', 'bonificações'], ['bonificacao', 'bonificação'],
  ['Reposicoes', 'Reposições'], ['Reposicao', 'Reposição'], ['reposicoes', 'reposições'], ['reposicao', 'reposição'],
  ['Transferencias', 'Transferências'], ['Transferencia', 'Transferência'], ['transferencias', 'transferências'], ['transferencia', 'transferência'],
  ['Conferencias', 'Conferências'], ['Conferencia', 'Conferência'], ['conferencias', 'conferências'], ['conferencia', 'conferência'],
  ['Analises', 'Análises'], ['Analise', 'Análise'], ['analises', 'análises'], ['analise', 'análise'],
  ['Saidas', 'Saídas'], ['Saida', 'Saída'], ['saidas', 'saídas'], ['saida', 'saída'],
  ['Logistica', 'Logística'], ['logistica', 'logística'], ['Utilitarios', 'Utilitários'], ['Utilitario', 'Utilitário'], ['utilitarios', 'utilitários'], ['utilitario', 'utilitário'],
  ['Consistencias', 'Consistências'], ['Consistencia', 'Consistência'], ['consistencias', 'consistências'], ['consistencia', 'consistência'],
  ['Precos', 'Preços'], ['Preco', 'Preço'], ['precos', 'preços'], ['preco', 'preço'],
  ['Referencias', 'Referências'], ['Referencia', 'Referência'], ['referencias', 'referências'], ['referencia', 'referência'],
  ['Instrucoes', 'Instruções'], ['Instrucao', 'Instrução'], ['instrucoes', 'instruções'], ['instrucao', 'instrução'],
  ['Formularios', 'Formulários'], ['Formulario', 'Formulário'], ['formularios', 'formulários'], ['formulario', 'formulário'],
  ['Temporarios', 'Temporários'], ['Temporarias', 'Temporárias'], ['Temporario', 'Temporário'], ['Temporaria', 'Temporária'],
  ['temporarios', 'temporários'], ['temporarias', 'temporárias'], ['temporario', 'temporário'], ['temporaria', 'temporária'],
  ['Primarios', 'Primários'], ['Primarias', 'Primárias'], ['Primario', 'Primário'], ['Primaria', 'Primária'],
  ['primarios', 'primários'], ['primarias', 'primárias'], ['primario', 'primário'], ['primaria', 'primária'],
  ['Secundarios', 'Secundários'], ['Secundarias', 'Secundárias'], ['Secundario', 'Secundário'], ['Secundaria', 'Secundária'],
  ['secundarios', 'secundários'], ['secundarias', 'secundárias'], ['secundario', 'secundário'], ['secundaria', 'secundária'],
  ['Notificacoes', 'Notificações'], ['Notificacao', 'Notificação'], ['notificacoes', 'notificações'], ['notificacao', 'notificação'],
  ['Aplicacoes', 'Aplicações'], ['Aplicacao', 'Aplicação'], ['aplicacoes', 'aplicações'], ['aplicacao', 'aplicação'],
  ['Validacoes', 'Validações'], ['Validacao', 'Validação'], ['validacoes', 'validações'], ['validacao', 'validação'],
  ['Autorizacoes', 'Autorizações'], ['Autorizacao', 'Autorização'], ['autorizacoes', 'autorizações'], ['autorizacao', 'autorização'],
  ['Administracao', 'Administração'], ['administracao', 'administração'], ['Organizacao', 'Organização'], ['organizacao', 'organização'],
  ['Visualizacao', 'Visualização'], ['visualizacao', 'visualização'], ['Localizacao', 'Localização'], ['localizacao', 'localização'],
  ['Classificacao', 'Classificação'], ['classificacao', 'classificação'], ['Identificacao', 'Identificação'], ['identificacao', 'identificação'],
  ['Comunicacao', 'Comunicação'], ['comunicacao', 'comunicação'], ['Criacao', 'Criação'], ['criacao', 'criação'],
  ['Remocao', 'Remoção'], ['remocao', 'remoção'], ['Importacao', 'Importação'], ['importacao', 'importação'],
  ['Exportacao', 'Exportação'], ['exportacao', 'exportação'], ['Preparacao', 'Preparação'], ['preparacao', 'preparação'],
  ['Comparacao', 'Comparação'], ['comparacao', 'comparação'], ['Protecao', 'Proteção'], ['protecao', 'proteção'],
  ['Atencao', 'Atenção'], ['atencao', 'atenção'], ['Geracao', 'Geração'], ['geracao', 'geração'],
  ['Reconciliacao', 'Reconciliação'], ['reconciliacao', 'reconciliação'], ['Persistencia', 'Persistência'], ['persistencia', 'persistência'],
  ['Preferencias', 'Preferências'], ['Preferencia', 'Preferência'], ['preferencias', 'preferências'], ['preferencia', 'preferência'],
  ['Digitacao', 'Digitação'], ['digitacao', 'digitação'], ['Exibicao', 'Exibição'], ['exibicao', 'exibição'],
  ['Resolucao', 'Resolução'], ['resolucao', 'resolução'], ['Intervencao', 'Intervenção'], ['intervencao', 'intervenção'],
  ['Restricoes', 'Restrições'], ['Restricao', 'Restrição'], ['restricoes', 'restrições'], ['restricao', 'restrição'],
  ['Associacao', 'Associação'], ['associacao', 'associação'], ['Manutencao', 'Manutenção'], ['manutencao', 'manutenção'],
  ['Recuperacao', 'Recuperação'], ['recuperacao', 'recuperação'], ['Rotacao', 'Rotação'], ['rotacao', 'rotação'],
  ['Expiracao', 'Expiração'], ['expiracao', 'expiração'], ['Revogacao', 'Revogação'], ['revogacao', 'revogação'],
  ['Automaticos', 'Automáticos'], ['Automaticas', 'Automáticas'], ['Automatico', 'Automático'], ['Automatica', 'Automática'],
  ['automaticos', 'automáticos'], ['automaticas', 'automáticas'], ['automatico', 'automático'], ['automatica', 'automática'],
  ['Concluidos', 'Concluídos'], ['Concluidas', 'Concluídas'], ['Concluido', 'Concluído'], ['Concluida', 'Concluída'],
  ['concluidos', 'concluídos'], ['concluidas', 'concluídas'], ['concluido', 'concluído'], ['concluida', 'concluída'],
  ['Validos', 'Válidos'], ['Validas', 'Válidas'], ['Valido', 'Válido'], ['Valida', 'Válida'],
  ['validos', 'válidos'], ['validas', 'válidas'], ['valido', 'válido'],
  ['Maximos', 'Máximos'], ['Maximas', 'Máximas'], ['Maximo', 'Máximo'], ['Maxima', 'Máxima'],
  ['maximos', 'máximos'], ['maximas', 'máximas'], ['maximo', 'máximo'], ['maxima', 'máxima'],
  ['Minimos', 'Mínimos'], ['Minimas', 'Mínimas'], ['Minimo', 'Mínimo'], ['Minima', 'Mínima'],
  ['minimos', 'mínimos'], ['minimas', 'mínimas'], ['minimo', 'mínimo'], ['minima', 'mínima'],
  ['Unicos', 'Únicos'], ['Unicas', 'Únicas'], ['Unico', 'Único'], ['Unica', 'Única'],
  ['unicos', 'únicos'], ['unicas', 'únicas'], ['unico', 'único'], ['unica', 'única'],
  ['Tecnicos', 'Técnicos'], ['Tecnicas', 'Técnicas'], ['Tecnico', 'Técnico'], ['Tecnica', 'Técnica'],
  ['tecnicos', 'técnicos'], ['tecnicas', 'técnicas'], ['tecnico', 'técnico'], ['tecnica', 'técnica'],
  ['Genericos', 'Genéricos'], ['Genericas', 'Genéricas'], ['Generico', 'Genérico'], ['Generica', 'Genérica'],
  ['genericos', 'genéricos'], ['genericas', 'genéricas'], ['generico', 'genérico'], ['generica', 'genérica'],
  ['Periodicos', 'Periódicos'], ['Periodicas', 'Periódicas'], ['Periodico', 'Periódico'], ['Periodica', 'Periódica'],
  ['periodicos', 'periódicos'], ['periodicas', 'periódicas'], ['periodico', 'periódico'], ['periodica', 'periódica'],
  ['Numericos', 'Numéricos'], ['Numericas', 'Numéricas'], ['Numerico', 'Numérico'], ['Numerica', 'Numérica'],
  ['numericos', 'numéricos'], ['numericas', 'numéricas'], ['numerico', 'numérico'], ['numerica', 'numérica'],
  ['Fisicos', 'Físicos'], ['Fisicas', 'Físicas'], ['Fisico', 'Físico'], ['Fisica', 'Física'],
  ['fisicos', 'físicos'], ['fisicas', 'físicas'], ['fisico', 'físico'], ['fisica', 'física'],
  ['Eletronicos', 'Eletrônicos'], ['Eletronicas', 'Eletrônicas'], ['Eletronico', 'Eletrônico'], ['Eletronica', 'Eletrônica'],
  ['eletronicos', 'eletrônicos'], ['eletronicas', 'eletrônicas'], ['eletronico', 'eletrônico'], ['eletronica', 'eletrônica'],
  ['Basicos', 'Básicos'], ['Basicas', 'Básicas'], ['Basico', 'Básico'], ['Basica', 'Básica'],
  ['basicos', 'básicos'], ['basicas', 'básicas'], ['basico', 'básico'], ['basica', 'básica'],
  ['Criticos', 'Críticos'], ['Criticas', 'Críticas'], ['Critico', 'Crítico'], ['Critica', 'Crítica'],
  ['criticos', 'críticos'], ['criticas', 'críticas'], ['critico', 'crítico'], ['critica', 'crítica'],
  ['Logica', 'Lógica'], ['logica', 'lógica'], ['Proprios', 'Próprios'], ['Proprias', 'Próprias'], ['Proprio', 'Próprio'], ['Propria', 'Própria'],
  ['proprios', 'próprios'], ['proprias', 'próprias'], ['proprio', 'próprio'], ['propria', 'própria'],
  ['Rapidos', 'Rápidos'], ['Rapidas', 'Rápidas'], ['Rapido', 'Rápido'], ['Rapida', 'Rápida'],
  ['rapidos', 'rápidos'], ['rapidas', 'rápidas'], ['rapido', 'rápido'], ['rapida', 'rápida'],
  ['Faceis', 'Fáceis'], ['Facil', 'Fácil'], ['faceis', 'fáceis'], ['facil', 'fácil'],
  ['Responsaveis', 'Responsáveis'], ['Responsavel', 'Responsável'], ['responsaveis', 'responsáveis'], ['responsavel', 'responsável'],
  ['Estaveis', 'Estáveis'], ['Estavel', 'Estável'], ['estaveis', 'estáveis'], ['estavel', 'estável'],
  ['Sensiveis', 'Sensíveis'], ['Sensivel', 'Sensível'], ['sensiveis', 'sensíveis'], ['sensivel', 'sensível'],
  ['Legiveis', 'Legíveis'], ['Legivel', 'Legível'], ['legiveis', 'legíveis'], ['legivel', 'legível'],
  ['Compativeis', 'Compatíveis'], ['Compativel', 'Compatível'], ['compativeis', 'compatíveis'], ['compativel', 'compatível'],
  ['Visiveis', 'Visíveis'], ['Visivel', 'Visível'], ['visiveis', 'visíveis'], ['visivel', 'visível'],
  ['Niveis', 'Níveis'], ['Nivel', 'Nível'], ['niveis', 'níveis'], ['nivel', 'nível'],
  ['Padroes', 'Padrões'], ['Padrao', 'Padrão'], ['padroes', 'padrões'], ['padrao', 'padrão'],
  ['Parametros', 'Parâmetros'], ['Parametro', 'Parâmetro'], ['parametros', 'parâmetros'], ['parametro', 'parâmetro'],
  ['Metodos', 'Métodos'], ['Metodo', 'Método'], ['metodos', 'métodos'], ['metodo', 'método'],
  ['Modulos', 'Módulos'], ['Modulo', 'Módulo'], ['modulos', 'módulos'], ['modulo', 'módulo'],
  ['Titulos', 'Títulos'], ['Titulo', 'Título'], ['titulos', 'títulos'], ['titulo', 'título'],
  ['Subtitulos', 'Subtítulos'], ['Subtitulo', 'Subtítulo'], ['subtitulos', 'subtítulos'], ['subtitulo', 'subtítulo'],
  ['Icones', 'Ícones'], ['Icone', 'Ícone'], ['icones', 'ícones'], ['icone', 'ícone'],
  ['Conteudos', 'Conteúdos'], ['Conteudo', 'Conteúdo'], ['conteudos', 'conteúdos'], ['conteudo', 'conteúdo'],
  ['Cabecalhos', 'Cabeçalhos'], ['Cabecalho', 'Cabeçalho'], ['cabecalhos', 'cabeçalhos'], ['cabecalho', 'cabeçalho'],
  ['Rodapes', 'Rodapés'], ['Rodape', 'Rodapé'], ['rodapes', 'rodapés'], ['rodape', 'rodapé'],
  ['Areas', 'Áreas'], ['Area', 'Área'], ['areas', 'áreas'], ['area', 'área'],
  ['Lancar', 'Lançar'], ['lancar', 'lançar'], ['Continuarao', 'Continuarão'], ['continuarao', 'continuarão'],
  ['Permanecera', 'Permanecerá'], ['permanecera', 'permanecerá'], ['Devera', 'Deverá'], ['devera', 'deverá'],
  ['Podera', 'Poderá'], ['podera', 'poderá'], ['Ficara', 'Ficará'], ['ficara', 'ficará'],
  ['Poderao', 'Poderão'], ['poderao', 'poderão'], ['Recebera', 'Receberá'], ['recebera', 'receberá'],
  ['Retomara', 'Retomará'], ['retomara', 'retomará'],
  ['Ha', 'Há'], ['ha', 'há'],
  ['Serao', 'Serão'], ['Sera', 'Será'], ['serao', 'serão'], ['sera', 'será'],
  ['Apos', 'Após'], ['apos', 'após'], ['Ate', 'Até'], ['ate', 'até'],
  ['Tambem', 'Também'], ['tambem', 'também'], ['Ja', 'Já'], ['ja', 'já'],
  ['Voce', 'Você'], ['voce', 'você'], ['Nao', 'Não'], ['nao', 'não'],
];

const technicalPropertyNames = new Set([
  'key', 'code', 'id', 'name', 'route', 'href', 'path', 'status', 'type',
  'jobType', 'routineKey', 'routineCode', 'routine_code', 'eventType',
  'aggregateType', 'scope', 'triggerSource', 'permissionCode', 'tableName',
  'operation', 'phase', 'icon', 'source', 'reason', 'errorClass', 'variant',
  'itemKey', 'pathname', 'legacyRoute', 'contextKey',
]);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function correctText(value) {
  let result = value;
  for (const [source, target] of replacements) {
    result = result.replace(new RegExp(`\\b${escapeRegExp(source)}\\b`, 'g'), target);
  }
  return result;
}

function collectFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  const result = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'build', '.gradle'].includes(entry.name)) continue;
      result.push(...collectFiles(absolute));
    } else if (supportedExtensions.has(path.extname(entry.name))) {
      result.push(absolute);
    }
  }
  return result;
}

function propertyName(parent) {
  if (!ts.isPropertyAssignment(parent)) return null;
  return ts.isIdentifier(parent.name) || ts.isStringLiteral(parent.name)
    ? parent.name.text
    : null;
}

function isTechnicalNode(node, sourceFile, rawText) {
  const normalizedFile = sourceFile.fileName.replaceAll('\\', '/');
  if (normalizedFile.includes('/database/migrations/')) return true;
  if (/\.(test|spec)\.[jt]sx?$/.test(normalizedFile)) return true;
  if (ts.isStringLiteral(node)) {
    const parent = node.parent;
    if (
      ts.isImportDeclaration(parent)
      || ts.isExportDeclaration(parent)
      || ts.isLiteralTypeNode(parent)
      || ts.isCaseClause(parent)
      || ts.isElementAccessExpression(parent)
    ) return true;
    if (
      ts.isBinaryExpression(parent)
      && [
        ts.SyntaxKind.EqualsEqualsToken,
        ts.SyntaxKind.EqualsEqualsEqualsToken,
        ts.SyntaxKind.ExclamationEqualsToken,
        ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ].includes(parent.operatorToken.kind)
    ) return true;
    if (ts.isPropertyAssignment(parent) && parent.initializer === node) {
      const name = propertyName(parent);
      if (name && technicalPropertyNames.has(name)) return true;
    }
    if (ts.isJsxAttribute(parent) && parent.initializer === node) {
      const name = parent.name.getText(sourceFile);
      if (technicalPropertyNames.has(name)) return true;
    }
  }
  const unquoted = rawText.trim().replace(/^['"`]/, '');
  if (
    unquoted.startsWith('@/')
    || unquoted.startsWith('./')
    || unquoted.startsWith('../')
    || unquoted.startsWith('/')
    || unquoted.startsWith('http:')
    || unquoted.startsWith('https:')
    || unquoted.startsWith('content:')
    || /^[a-z0-9_.:/-]+['"`]?$/.test(unquoted)
    || /^[a-z0-9_-]+:[a-z0-9_-]+['"`]?$/.test(unquoted)
    || /^['"`]?[a-z_]+\.[a-z_.-]+['"`]?$/.test(rawText.trim())
  ) {
    return true;
  }
  if (/\b(?:SELECT|INSERT|UPDATE|DELETE|CREATE TABLE|ALTER TABLE|PRAGMA)\b/i.test(rawText)) {
    return true;
  }
  return false;
}

function reviewTypeScriptFile(file) {
  const original = fs.readFileSync(file, 'utf8');
  const scriptKind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(file, original, ts.ScriptTarget.Latest, true, scriptKind);
  const edits = [];

  function visit(node) {
    if (
      ts.isStringLiteral(node)
      || ts.isNoSubstitutionTemplateLiteral(node)
      || ts.isTemplateHead(node)
      || ts.isTemplateMiddle(node)
      || ts.isTemplateTail(node)
      || ts.isJsxText(node)
    ) {
      const raw = node.getText(sourceFile);
      if (!isTechnicalNode(node, sourceFile, raw)) {
        const corrected = correctText(raw);
        if (corrected !== raw) {
          edits.push({ start: node.getStart(sourceFile), end: node.getEnd(), corrected, raw });
        } else if (/\p{L}+\(s\)/u.test(raw)) {
          edits.push({
            start: node.getStart(sourceFile),
            end: node.getEnd(),
            corrected: 'Use formas explícitas para singular e plural.',
            raw,
            checkOnly: true,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (edits.length === 0) return [];
  if (fix) {
    let updated = original;
    const applicableEdits = edits
      .filter((edit) => !edit.checkOnly)
      .sort((left, right) => right.start - left.start);
    for (const edit of applicableEdits) {
      updated = `${updated.slice(0, edit.start)}${edit.corrected}${updated.slice(edit.end)}`;
    }
    fs.writeFileSync(file, updated, 'utf8');
  }
  return edits.map((edit) => ({ file, ...edit }));
}

function reviewKotlinFile(file) {
  const original = fs.readFileSync(file, 'utf8');
  const edits = [];
  const updated = original.replace(/"(?:\\.|[^"\\])*"/g, (raw, offset) => {
    if (/^"[a-z_]+"$/.test(raw)) return raw;
    const corrected = correctText(raw);
    if (corrected !== raw) edits.push({ file, start: offset, raw, corrected });
    return corrected;
  });
  if (fix && updated !== original) fs.writeFileSync(file, updated, 'utf8');
  return edits;
}

const files = roots.flatMap((root) => collectFiles(path.join(projectRoot, root)));
const issues = files.flatMap((file) =>
  file.endsWith('.kt') ? reviewKotlinFile(file) : reviewTypeScriptFile(file),
);

if (issues.length > 0 && !fix) {
  for (const issue of issues) {
    const relative = path.relative(projectRoot, issue.file);
    console.error(`${relative}: ${issue.raw.trim()} -> ${issue.corrected.trim()}`);
  }
  console.error(`Foram encontrados ${issues.length} textos visíveis suspeitos.`);
  process.exitCode = 1;
} else if (fix) {
  const changedFiles = new Set(issues.map((issue) => issue.file));
  console.log(`${issues.length} correções aplicadas em ${changedFiles.size} arquivos.`);
} else {
  console.log('Textos visíveis verificados sem termos conhecidos sem acentuação.');
}
