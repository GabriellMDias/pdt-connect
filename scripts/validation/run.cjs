const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const profiles = require('./profiles.cjs');
const root = path.resolve(__dirname, '../..');

function selectedProfiles(args) {
  const names = args.length ? args : Object.keys(profiles).filter((p) => p !== 'node20-build');
  for (const name of names) if (!Object.hasOwn(profiles, name)) throw new Error(`Unknown validation profile: ${name}`);
  return names;
}

function pnpmInvocation(executable, args) {
  // pnpm can be a JavaScript CLI or the standalone native executable (@pnpm/exe).
  return /\.[cm]?js$/i.test(executable)
    ? { command: process.execPath, args: [executable, ...args] }
    : { command: executable, args };
}

function validationEnvironment(original) {
  const options = original.NODE_OPTIONS ?? '';
  // Match the existing Docker build budget; preserve an explicit operator limit.
  const hasHeapLimit = /(?:^|\s)--max[-_]old[-_]space[-_]size(?:=|\s|$)/.test(options);
  return { ...original, NODE_OPTIONS: hasHeapLimit ? options : [options, '--max-old-space-size=4096'].filter(Boolean).join(' ') };
}

function main() {
  const names = selectedProfiles(process.argv.slice(2));
  const major = Number(process.versions.node.split('.')[0]);
  const toolingMajor = Number(fs.readFileSync(path.join(root, '.node-version'), 'utf8').trim().split('.')[0]);
  if (major !== (names.every((n) => n === 'node20-build') ? 20 : toolingMajor)) throw new Error(`Use Node ${toolingMajor} for validation, or Node 20 for the node20-build compatibility profile.`);
  const pnpm = process.env.npm_execpath;
  if (!pnpm || !fs.existsSync(pnpm)) throw new Error('Run through pnpm: pnpm validate or pnpm validate:<profile>.');
  const start = Date.now();
  for (const name of names) {
    for (const [label, args] of profiles[name]) {
      console.log(`\n[${name}] ${label}`);
      const invocation = pnpmInvocation(fs.realpathSync(pnpm), args);
      const result = spawnSync(invocation.command, invocation.args, { cwd: root, stdio: 'inherit', shell: false, env: validationEnvironment(process.env) });
      if (result.error || result.status !== 0) throw new Error(`${name}: ${label} failed (${result.signal ?? result.status ?? result.error?.code}).`);
    }
  }
  console.log(`\nValidated ${names.join(', ')} in ${Math.round((Date.now()-start)/1000)}s.`);
}
module.exports = { selectedProfiles, pnpmInvocation, validationEnvironment };
if (require.main === module) try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
