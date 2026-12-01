const fs = require('node:fs');
const path = require('node:path');
const { root, files } = require('./runtime.cjs');

function slug(text) {
  return text.trim().toLowerCase().replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N}_\-\s]/gu, '').replace(/\s/g, '-');
}
function withoutFences(text) { return text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, ''); }
function anchors(text) {
  const result = new Set(), counts = new Map();
  for (const match of withoutFences(text).matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = slug(match[1]);
    const count = counts.get(base) ?? 0;
    result.add(base+(count?'-'+count:'')); counts.set(base, count+1);
  }
  for (const match of text.matchAll(/<(?:a|span)\s+(?:id|name)=["']([^"']+)["']/g)) result.add(match[1]);
  return result;
}
function checkLinks() {
  const candidates = ['README.md', 'AGENTS.md', ...files('docs', (n) => n.endsWith('.md')),
    ...['api', 'web', 'mobile', 'pdt-display'].flatMap((app) => [`apps/${app}/README.md`, `apps/${app}/AGENTS.md`])];
  const errors = [];
  for (const file of candidates) {
    const text = withoutFences(fs.readFileSync(path.join(root, file), 'utf8')).replace(/`[^`\n]+`/g, '');
    for (const match of text.matchAll(/!?\[[^\]\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+["'][^"']*["'])?\)/g)) {
      const url = match[1].replace(/^<|>$/g, '');
      if (/^(?:https?:|mailto:|plugin:|app:|codex:|data:)/.test(url)) continue;
      const [pathname, fragment] = url.split('#');
      const target = pathname ? path.resolve(root, path.dirname(file), decodeURIComponent(pathname)) : path.join(root, file);
      if (!target.startsWith(root+path.sep) || !fs.existsSync(target)) { errors.push(`${file}: missing target ${url}`); continue; }
      if (fragment && target.endsWith('.md') && !anchors(fs.readFileSync(target, 'utf8')).has(decodeURIComponent(fragment))) errors.push(`${file}: missing anchor ${url}`);
    }
  }
  if (fs.existsSync(path.join(root, 'guides'))) errors.push('guides must not exist; docs is canonical');
  return errors;
}
if (require.main === module) {
  const errors = checkLinks();
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log('Verified documentation links and anchors.');
}
module.exports = { slug, anchors, checkLinks };
