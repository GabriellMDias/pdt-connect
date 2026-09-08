import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const appDirectory = resolve(scriptDirectory, '..');
const androidDirectory = join(appDirectory, 'android');
const isWindows = process.platform === 'win32';

function javaExecutable(javaHome) {
  return join(javaHome, 'bin', isWindows ? 'java.exe' : 'java');
}

function javaMajorVersion(javaHome) {
  const executable = javaExecutable(javaHome);
  if (!existsSync(executable)) return null;

  const result = spawnSync(executable, ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const match = output.match(/version "(?:(\d+)\.)?(\d+)/);
  if (!match) return null;

  return Number(match[1] ?? match[2]);
}

function resolveJavaHome() {
  const candidates = [
    process.env.JAVA_HOME,
    isWindows
      ? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr')
      : null,
    process.platform === 'darwin'
      ? '/Applications/Android Studio.app/Contents/jbr/Contents/Home'
      : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const major = javaMajorVersion(candidate);
    if (major !== null && major >= 17) return candidate;
  }

  throw new Error(
    'JDK 17 ou superior não encontrado. Configure JAVA_HOME ou use o JBR do Android Studio.',
  );
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: appDirectory,
    env: process.env,
    stdio: 'inherit',
    windowsHide: true,
    ...options,
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const expoCli = join(appDirectory, 'node_modules', 'expo', 'bin', 'cli');
if (!existsSync(expoCli)) {
  throw new Error('Dependências ausentes. Execute npm.cmd --prefix apps/pdt-display install.');
}

run(process.execPath, [expoCli, 'prebuild', '--platform', 'android']);

const javaHome = resolveJavaHome();
const buildEnvironment = {
  ...process.env,
  JAVA_HOME: javaHome,
  NODE_ENV: process.env.NODE_ENV ?? 'development',
};
const gradleWrapper = join(androidDirectory, isWindows ? 'gradlew.bat' : 'gradlew');

if (isWindows) {
  run(
    process.env.ComSpec ?? 'cmd.exe',
    ['/d', '/s', '/c', gradleWrapper, ':app:assembleDebug', '--no-daemon'],
    { cwd: androidDirectory, env: buildEnvironment },
  );
} else {
  run(gradleWrapper, [':app:assembleDebug', '--no-daemon'], {
    cwd: androidDirectory,
    env: buildEnvironment,
  });
}

const apkPath = join(androidDirectory, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (!existsSync(apkPath)) {
  throw new Error(`Build concluído sem encontrar o APK esperado em ${apkPath}.`);
}

console.log(`\nAPK debug gerado em: ${apkPath}`);
