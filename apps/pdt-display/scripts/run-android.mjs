import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const appDirectory = resolve(scriptDirectory, '..');
const isWindows = process.platform === 'win32';

function javaExecutable(javaHome) {
  return join(javaHome, 'bin', isWindows ? 'java.exe' : 'java');
}

function javaMajorVersion(javaHome) {
  if (!javaHome || !existsSync(javaExecutable(javaHome))) return null;

  const result = spawnSync(javaExecutable(javaHome), ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const match = output.match(/version\s+"(?:1\.)?(\d+)/i);
  return match ? Number(match[1]) : null;
}

const candidates = [
  process.env.PDT_DISPLAY_JAVA_HOME,
  isWindows
    ? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr')
    : null,
  process.platform === 'darwin'
    ? '/Applications/Android Studio.app/Contents/jbr/Contents/Home'
    : null,
  process.env.JAVA_HOME,
].filter(Boolean);

const javaHome = candidates.find((candidate) => {
  const major = javaMajorVersion(candidate);
  return major !== null && major >= 17;
});

if (!javaHome) {
  console.error(
    'JDK 17 ou superior não encontrado. Instale o Android Studio ou defina PDT_DISPLAY_JAVA_HOME.',
  );
  process.exit(1);
}

const javaMajor = javaMajorVersion(javaHome);
const environment = {
  ...process.env,
  JAVA_HOME: javaHome,
  PATH: `${join(javaHome, 'bin')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}`,
};
const expoCli = join(appDirectory, 'node_modules', 'expo', 'bin', 'cli');

if (!existsSync(expoCli)) {
  console.error('Dependências ausentes. Execute npm.cmd --prefix apps/pdt-display install.');
  process.exit(1);
}

console.log(`[android-tv] Usando JDK ${javaMajor}: ${javaHome}`);

const result = spawnSync(
  process.execPath,
  [expoCli, 'run:android', ...process.argv.slice(2)],
  {
    cwd: appDirectory,
    env: environment,
    stdio: 'inherit',
    windowsHide: false,
  },
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);

