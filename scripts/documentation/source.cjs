const fs = require('node:fs');
const path = require('node:path');
const { root, ts, files } = require('./runtime.cjs');

function parse(file) {
  return ts.createSourceFile(file, fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n'), ts.ScriptTarget.Latest, true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}
function decorators(node) { return ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : []; }
function decorator(node, name) {
  return decorators(node).map((d) => d.expression)
    .find((e) => ts.isCallExpression(e) && e.expression.getText() === name);
}
function literal(node) {
  if (!node) return '';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  throw new Error(`Expected static route string: ${node.getText()}`);
}
const isExported = (n) => n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

function collectApi() {
  const http = parse('apps/api/src/http/configure-http.ts');
  const prefix = http.statements.filter(ts.isVariableStatement).flatMap((s) => s.declarationList.declarations).find((d) => d.name.getText(http) === 'API_PREFIX');
  if (!prefix) throw new Error('Missing canonical API_PREFIX');
  const globalPrefix = literal(prefix.initializer);
  const controllers = [];
  const dtos = [];
  for (const file of files('apps/api/src', (n) => n.endsWith('.controller.ts') || n.endsWith('.dto.ts'))) {
    const source = parse(file);
    for (const node of source.statements) {
      if (!ts.isClassDeclaration(node)) continue;
      const controller = decorator(node, 'Controller');
      if (!controller) {
        if (file.endsWith('.dto.ts') && isExported(node)) dtos.push({ file, name: node.name.text,
          heritage: node.heritageClauses?.map((h) => h.getText(source)) ?? [],
          fields: node.members.filter(ts.isPropertyDeclaration).map((p) => ({
            name: p.name.getText(source), type: p.type?.getText(source) ?? 'inferred', optional: !!p.questionToken,
            decorators: decorators(p).map((d) => d.getText(source)),
          })) });
        continue;
      }
      const prefix = controller.arguments[0] ? literal(controller.arguments[0]) : '';
      const routes = [];
      for (const member of node.members.filter(ts.isMethodDeclaration)) {
        const method = ['Get', 'Post', 'Put', 'Patch', 'Delete', 'Options', 'Head', 'All', 'Sse'].find((name) => decorator(member, name));
        if (!method) continue;
        const route = decorator(member, method);
        const suffixes = route.arguments[0] ? literal(route.arguments[0]) : '';
        const operation = decorator(member, 'ApiOperation');
        let summary = '';
        const obj = operation?.arguments[0];
        if (obj && ts.isObjectLiteralExpression(obj)) {
          const p = obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(source) === 'summary');
          if (p && ts.isStringLiteral(p.initializer)) summary = p.initializer.text;
        }
        for (const base of Array.isArray(prefix) ? prefix : [prefix]) {
          for (const suffix of Array.isArray(suffixes) ? suffixes : [suffixes]) routes.push({
            method: method === 'Sse' ? 'GET' : method.toUpperCase(), path: '/'+[globalPrefix, base, suffix].filter(Boolean).join('/'),
            handler: member.name.getText(source), summary,
            line: source.getLineAndCharacterOfPosition(member.getStart(source)).line + 1,
            policy: [...decorators(node), ...decorators(member)].map((d) => d.getText(source)),
            parameters: member.parameters.map((p) => p.getText(source)), returnType: member.type?.getText(source) ?? null,
          });
        }
      }
      controllers.push({ name: node.name.text, file, routes });
    }
  }
  return { controllers, dtos };
}

function componentExports(source) {
  const names = [];
  for (const node of source.statements) {
    if (ts.isFunctionDeclaration(node) && isExported(node) && node.name && /^[A-Z]/.test(node.name.text)) names.push(node.name.text);
    if (ts.isFunctionDeclaration(node) && isExported(node) && !node.name) names.push('default');
    if (ts.isClassDeclaration(node) && isExported(node) && node.heritageClauses?.some((h) => /(?:React\.)?(?:Pure)?Component/.test(h.getText(source)))) names.push(node.name?.text ?? 'default');
    if (ts.isVariableStatement(node) && isExported(node)) {
      for (const decl of node.declarationList.declarations) {
        if (/^[A-Z]/.test(decl.name.getText(source)) && decl.initializer &&
          (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer) || ts.isCallExpression(decl.initializer))) names.push(decl.name.getText(source));
      }
    }
    if (ts.isExportAssignment(node) && ts.isIdentifier(node.expression) && /^[A-Z]/.test(node.expression.text)) names.push(node.expression.text);
    if (ts.isExportAssignment(node) && ts.isCallExpression(node.expression)) {
      const wrapped = node.expression.arguments[0];
      if (wrapped && ts.isIdentifier(wrapped) && /^[A-Z]/.test(wrapped.text)) names.push(wrapped.text);
      if (wrapped && ts.isFunctionExpression(wrapped) && wrapped.name && /^[A-Z]/.test(wrapped.name.text)) names.push(wrapped.name.text);
    }
    if (ts.isExportAssignment(node) && (ts.isArrowFunction(node.expression) || ts.isFunctionExpression(node.expression))) names.push('default');
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const item of node.exportClause.elements) if (/^[A-Z]/.test(item.name.text) && !item.isTypeOnly && !node.isTypeOnly) names.push(item.name.text);
    }
  }
  return [...new Set(names)];
}

function componentExample(component, example) {
  const invalid = (reason) => { throw new Error(`Invalid component example for ${component}: ${reason}`); };
  if (!example || typeof example !== 'object' || Array.isArray(example)) invalid('expected an example object');
  if (typeof example.label !== 'string' || !example.label.trim()) invalid('missing label');
  if (example.source === undefined) {
    if (typeof example.code !== 'string' || !example.code.trim() || example.export !== undefined) invalid('provide inline code or a source/export pair');
    return example;
  }
  if (example.code !== undefined) invalid('source and inline code cannot coexist');
  const app = component.split('/')[1];
  if (app !== 'web') invalid('executable examples are currently supported only for Web');
  if (typeof example.source !== 'string' || !new RegExp(`^apps/${app}/test/components/[a-z0-9-]+\\.example\\.tsx$`).test(example.source)) invalid('source must be an owned test/components/*.example.tsx file');
  const target = path.join(root, example.source);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) invalid(`missing source ${example.source}`);
  if (fs.realpathSync(target) !== path.join(fs.realpathSync(root), example.source)) invalid('symlinked example source');
  const source = parse(example.source);
  if (source.parseDiagnostics.length) invalid(`invalid TypeScript in ${example.source}`);
  if (!componentExports(source).includes(example.export)) invalid(`missing component export ${example.export}`);
  const importsOwner = source.statements.filter(ts.isImportDeclaration).some((node) => {
    if (node.importClause?.isTypeOnly || !node.importClause || !ts.isStringLiteral(node.moduleSpecifier)) return false;
    const imported = node.moduleSpecifier.text;
    if (!imported.startsWith('.')) return false;
    const resolved = path.resolve(path.dirname(target), imported);
    return [resolved, resolved+'.tsx'].includes(path.resolve(root, component));
  });
  if (!importsOwner) invalid('source must directly import its documented component');
  return { ...example, code: fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n').trimEnd() };
}

function collectComponents(metadata) {
  const inventory = [];
  const roots = ['apps/web/src', 'apps/mobile/src', 'apps/mobile/app', 'apps/mobile/components', 'apps/pdt-display/src'];
  const selected = new Set(Object.keys(metadata));
  const sources = [...roots.flatMap((r) => files(r, (n) => n.endsWith('.tsx') && !/\.(test|spec)\.tsx$/.test(n))), 'apps/pdt-display/App.tsx'];
  for (const file of sources.sort()) {
    const source = parse(file);
    const exports = componentExports(source);
    if (!exports.length) continue;
    const required = file.startsWith('apps/web/src/components/') || file.startsWith('apps/mobile/src/components/') ||
      file.startsWith('apps/mobile/src/features/shared/') || file.startsWith('apps/mobile/components/') || file.startsWith('apps/pdt-display/src/');
    if (required && !selected.has(file)) throw new Error(`Component metadata missing: ${file} (${exports.join(', ')})`);
    if (metadata[file] && JSON.stringify([...metadata[file].exports].sort()) !== JSON.stringify([...exports].sort())) {
      throw new Error(`Component exports changed: ${file}`);
    }
    if (metadata[file]) {
      const entry = metadata[file];
      if (['owner', 'summary', 'usage', 'accessibility'].some((key) => typeof entry[key] !== 'string' || !entry[key].trim()) ||
          !['shared', 'application', 'legacy-scaffold', 'feature'].includes(entry.scope) ||
          !Array.isArray(entry.states) || !entry.states.length || entry.states.some((s) => typeof s !== 'string' || !s.trim()) ||
          (entry.examples !== undefined && !Array.isArray(entry.examples))) throw new Error(`Incomplete component metadata: ${file}`);
    }
    const contract = source.statements.filter((n) => ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n))
      .map((n) => n.getText(source));
    const signatures = [];
    for (const n of source.statements) {
      if (ts.isFunctionDeclaration(n) && n.name && exports.includes(n.name.text)) {
        signatures.push(`${n.name.text}${n.typeParameters ? '<'+n.typeParameters.map((p) => p.getText(source)).join(', ')+'>' : ''}(${n.parameters.map((p) => p.getText(source)).join(', ')})`);
      }
    }
    inventory.push({ file, exports, contract, signatures, metadata: metadata[file] ? { ...metadata[file], examples: metadata[file].examples?.map((example) => componentExample(file, example)) } : null,
      disposition: selected.has(file) ? 'catalogued' : 'feature-owned' });
  }
  for (const key of selected) if (!inventory.some((entry) => entry.file === key)) throw new Error(`Stale component metadata: ${key}`);
  return inventory;
}

module.exports = { parse, collectApi, collectComponents, componentExports, componentExample };
