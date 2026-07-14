const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function javaExecutable(javaHome) {
  return path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
}

function readJavaMajor(javaHome) {
  if (!javaHome || !fs.existsSync(javaExecutable(javaHome))) return null;
  const result = spawnSync(javaExecutable(javaHome), ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const match = output.match(/version\s+"(?:1\.)?(\d+)/i);
  return match ? Number(match[1]) : null;
}

function resolvePathJavaHome() {
  const result = spawnSync('java', ['-XshowSettings:properties', '-version'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return output.match(/^\s*java\.home\s*=\s*(.+)$/m)?.[1]?.trim() ?? null;
}

function candidateJavaHomes() {
  const candidates = [
    process.env.PDT_JAVA_HOME,
    process.env.ANDROID_STUDIO_JBR,
  ];

  if (process.platform === 'win32') {
    candidates.push(
      path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr'),
    );
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Android Studio.app/Contents/jbr/Contents/Home');
  } else {
    candidates.push('/opt/android-studio/jbr', path.join(os.homedir(), 'android-studio', 'jbr'));
  }

  candidates.push(process.env.JAVA_HOME, resolvePathJavaHome());
  return [...new Set(candidates.filter(Boolean).map((candidate) => path.resolve(candidate)))];
}

function resolveCompatibleJava() {
  for (const javaHome of candidateJavaHomes()) {
    const major = readJavaMajor(javaHome);
    if (major != null && major >= 17) return { javaHome, major };
  }
  return null;
}

const compatibleJava = resolveCompatibleJava();
if (!compatibleJava) {
  console.error(
    'JDK 17 ou superior nao encontrado. Instale o Android Studio ou defina PDT_JAVA_HOME para um JDK compativel.',
  );
  process.exit(1);
}

process.env.JAVA_HOME = compatibleJava.javaHome;
process.env.PATH = `${path.join(compatibleJava.javaHome, 'bin')}${path.delimiter}${process.env.PATH ?? ''}`;
console.log(`[android] Usando JDK ${compatibleJava.major}: ${compatibleJava.javaHome}`);

const expoCli = require.resolve('expo/bin/cli');
const result = spawnSync(process.execPath, [expoCli, 'run:android', ...process.argv.slice(2)], {
  cwd: path.resolve(__dirname, '..'),
  env: process.env,
  stdio: 'inherit',
  windowsHide: false,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
