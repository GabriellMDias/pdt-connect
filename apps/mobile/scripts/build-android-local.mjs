import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { homedir, platform } from "node:os";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
} from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import process from "node:process";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const mobileDirectory = resolve(scriptDirectory, "..");
const repositoryRoot = resolve(mobileDirectory, "..", "..");
const androidDirectory = join(mobileDirectory, "android");
const androidAppDirectory = join(androidDirectory, "app");
const gradleInitScript = join(
  scriptDirectory,
  "android-local-build.init.gradle",
);
const expectedPackageName = "com.gabrielmdias.pdtmobile";
const expectedCompileSdk = 36;
const minimumJavaMajor = 17;
const signingVariableNames = {
  storeFile: {
    environment: "ANDROID_RELEASE_STORE_FILE",
    gradle: "PDT_UPLOAD_STORE_FILE",
  },
  storePassword: {
    environment: "ANDROID_RELEASE_STORE_PASSWORD",
    gradle: "PDT_UPLOAD_STORE_PASSWORD",
  },
  keyAlias: {
    environment: "ANDROID_RELEASE_KEY_ALIAS",
    gradle: "PDT_UPLOAD_KEY_ALIAS",
  },
  keyPassword: {
    environment: "ANDROID_RELEASE_KEY_PASSWORD",
    gradle: "PDT_UPLOAD_KEY_PASSWORD",
  },
};

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function cleanValue(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseKeyValueFile(content) {
  const result = {};
  for (const rawLine of String(content).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    const separator = line.search(/[=:]/);
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    const value = cleanValue(line.slice(separator + 1));
    if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) result[key] = value;
  }
  return result;
}

function readKeyValueFile(path) {
  return existsSync(path)
    ? parseKeyValueFile(readFileSync(path, "utf8"))
    : {};
}

function expandLocalPath(value) {
  const normalized = cleanValue(value)
    .replace(/^~(?=[/\\])/, homedir())
    .replace(/%USERPROFILE%/gi, homedir());
  return isAbsolute(normalized)
    ? resolve(normalized)
    : resolve(repositoryRoot, normalized);
}

function firstValue(...values) {
  return values.map(cleanValue).find(Boolean) ?? "";
}

function loadConfiguration(environment = process.env) {
  const rootEnvironment = readKeyValueFile(join(repositoryRoot, ".env"));
  const productionEnvironment = readKeyValueFile(
    join(mobileDirectory, ".env.production.local"),
  );
  const userGradleProperties = readKeyValueFile(
    join(homedir(), ".gradle", "gradle.properties"),
  );

  const signing = Object.fromEntries(
    Object.entries(signingVariableNames).map(([key, names]) => [
      key,
      firstValue(
        environment[names.environment],
        userGradleProperties[names.gradle],
        productionEnvironment[names.environment],
        rootEnvironment[names.environment],
      ),
    ]),
  );

  const referenceApk = firstValue(
    environment.PDT_RELEASE_REFERENCE_APK,
    userGradleProperties.PDT_RELEASE_REFERENCE_APK,
    productionEnvironment.PDT_RELEASE_REFERENCE_APK,
    rootEnvironment.PDT_RELEASE_REFERENCE_APK,
  );
  const expectedCertificateSha256 = normalizeFingerprint(
    firstValue(
      environment.PDT_RELEASE_CERT_SHA256,
      userGradleProperties.PDT_RELEASE_CERT_SHA256,
      productionEnvironment.PDT_RELEASE_CERT_SHA256,
      rootEnvironment.PDT_RELEASE_CERT_SHA256,
    ),
  );

  return {
    signing: {
      ...signing,
      storeFile: signing.storeFile
        ? expandLocalPath(signing.storeFile)
        : "",
    },
    referenceApk: referenceApk ? expandLocalPath(referenceApk) : "",
    expectedCertificateSha256,
    toolEnvironment: {
      PDT_JAVA_HOME: firstValue(
        environment.PDT_JAVA_HOME,
        userGradleProperties.PDT_JAVA_HOME,
        productionEnvironment.PDT_JAVA_HOME,
        rootEnvironment.PDT_JAVA_HOME,
      ),
      ANDROID_STUDIO_JBR: firstValue(
        environment.ANDROID_STUDIO_JBR,
        userGradleProperties.ANDROID_STUDIO_JBR,
        productionEnvironment.ANDROID_STUDIO_JBR,
        rootEnvironment.ANDROID_STUDIO_JBR,
      ),
      JAVA_HOME: firstValue(
        environment.JAVA_HOME,
        userGradleProperties.JAVA_HOME,
        productionEnvironment.JAVA_HOME,
        rootEnvironment.JAVA_HOME,
      ),
      ANDROID_HOME: firstValue(
        environment.ANDROID_HOME,
        userGradleProperties.ANDROID_HOME,
        productionEnvironment.ANDROID_HOME,
        rootEnvironment.ANDROID_HOME,
      ),
      ANDROID_SDK_ROOT: firstValue(
        environment.ANDROID_SDK_ROOT,
        userGradleProperties.ANDROID_SDK_ROOT,
        productionEnvironment.ANDROID_SDK_ROOT,
        rootEnvironment.ANDROID_SDK_ROOT,
      ),
    },
  };
}

export function parseJavaMajor(output) {
  const match = String(output).match(
    /(?:java|openjdk) version "(?:1\.)?(\d+)(?:[._"][^"]*)?"/i,
  );
  return match ? Number(match[1]) : null;
}

export function normalizeFingerprint(value) {
  return String(value ?? "")
    .replace(/[^a-f0-9]/gi, "")
    .toLowerCase();
}

export function parseApkSignerOutput(output) {
  const text = String(output);
  const fingerprint =
    text.match(/certificate SHA-256 digest:\s*([a-f0-9:]+)/i)?.[1] ?? "";
  const subject =
    text.match(/certificate DN:\s*(.+)/i)?.[1]?.trim() ?? "";
  const verified =
    /\bVerifies\b/i.test(text) &&
    !/DOES NOT VERIFY|Verification failed/i.test(text);
  return {
    verified,
    certificateSha256: normalizeFingerprint(fingerprint),
    subject,
    isDebug:
      /CN=Android Debug/i.test(subject) ||
      /androiddebugkey/i.test(text),
  };
}

export function parseKeytoolOutput(output) {
  const text = String(output);
  const fingerprint =
    text.match(/SHA-?256:\s*([a-f0-9:]+)/i)?.[1] ?? "";
  const subject =
    text.match(/(?:Owner|Propriet[áa]rio):\s*(.+)/i)?.[1]?.trim() ?? "";
  return {
    certificateSha256: normalizeFingerprint(fingerprint),
    subject,
    isDebug:
      /CN=Android Debug/i.test(subject) ||
      /Alias name:\s*androiddebugkey/i.test(text),
  };
}

export function parseAaptBadging(output) {
  const text = String(output);
  const packageLine = text.match(
    /^package:\s+name='([^']+)'\s+versionCode='([^']+)'\s+versionName='([^']+)'/m,
  );
  const sdk = text.match(/^sdkVersion:'([^']+)'/m)?.[1] ?? null;
  const targetSdk =
    text.match(/^targetSdkVersion:'([^']+)'/m)?.[1] ?? null;
  const nativeCodeLine = text.match(/^native-code:\s*(.+)$/m)?.[1] ?? "";
  const architectures = Array.from(
    nativeCodeLine.matchAll(/'([^']+)'/g),
    (match) => match[1],
  );

  return {
    applicationId: packageLine?.[1] ?? "",
    versionCode: packageLine ? Number(packageLine[2]) : null,
    versionName: packageLine?.[3] ?? "",
    minSdk: sdk ? Number(sdk) : null,
    targetSdk: targetSdk ? Number(targetSdk) : null,
    architectures,
    debuggable: /^application-debuggable\b/m.test(text),
  };
}

export function artifactFilename(versionName, versionCode, extension) {
  const safeVersion = String(versionName).replace(/[^0-9A-Za-z._-]/g, "-");
  const safeExtension = String(extension).replace(/^\./, "").toLowerCase();
  return `pdt-connect-${safeVersion}-${versionCode}-release.${safeExtension}`;
}

export function gradlePreflightTaskArguments(
  shouldValidateMetadata,
  initScriptPath,
) {
  return [
    ":app:tasks",
    "--all",
    ...(shouldValidateMetadata
      ? [":app:validatePdtReleaseMetadata"]
      : []),
    "--console=plain",
    ...(shouldValidateMetadata
      ? ["--init-script", initScriptPath]
      : []),
  ];
}

export function compareReleaseVersion(current, reference) {
  if (!reference?.versionCode) return null;
  if (current.versionCode <= reference.versionCode) {
    return `versionCode ${current.versionCode} deve ser maior que o APK de referência (${reference.versionCode}).`;
  }
  return null;
}

export function missingSigningProperties(signing) {
  return Object.entries(signingVariableNames)
    .filter(([key]) => !cleanValue(signing?.[key]))
    .map(([, names]) => names.gradle);
}

function createReporter() {
  const errors = [];
  const warnings = [];
  return {
    errors,
    warnings,
    ok(label, detail = "") {
      console.log(`[OK] ${label}${detail ? `: ${detail}` : ""}`);
    },
    warn(label, detail) {
      warnings.push(`${label}: ${detail}`);
      console.warn(`[AVISO] ${label}: ${detail}`);
    },
    error(label, detail) {
      errors.push(`${label}: ${detail}`);
      console.error(`[ERRO] ${label}: ${detail}`);
    },
  };
}

function conciseCommandError(error) {
  const output = `${error?.stdout ?? ""}\n${error?.stderr ?? ""}`.trim();
  if (/services\.gradle\.org|forceFetch|Permission denied: connect/i.test(output)) {
    return "a distribuição do Gradle não está em cache e não pôde ser baixada; verifique a rede.";
  }
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !line.startsWith("at ") &&
        !line.startsWith("... "),
    );
  return lines.at(-1) || error?.message || "comando externo falhou.";
}

function commandInvocation(command, args) {
  if (
    platform() === "win32" &&
    [".cmd", ".bat"].includes(extname(command).toLowerCase())
  ) {
    return {
      command: process.env.ComSpec || "cmd.exe",
      args: ["/d", "/s", "/c", command, ...args],
    };
  }
  return { command, args };
}

async function runCommand(
  command,
  args,
  { cwd = repositoryRoot, env = process.env, capture = false } = {},
) {
  const invocation = commandInvocation(command, args);
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(invocation.command, invocation.args, {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    });
    let stdout = "";
    let stderr = "";
    if (capture) {
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
    }
    child.on("error", rejectPromise);
    child.on("close", (code) => {
      if (code === 0) {
        resolvePromise({ stdout, stderr });
        return;
      }
      const error = new Error(
        `${basename(command)} terminou com código ${code}.`,
      );
      error.stdout = stdout;
      error.stderr = stderr;
      error.exitCode = code;
      rejectPromise(error);
    });
  });
}

function localBinary(name) {
  return join(
    mobileDirectory,
    "node_modules",
    ".bin",
    platform() === "win32" ? `${name}.cmd` : name,
  );
}

function gradleWrapper() {
  return join(
    androidDirectory,
    platform() === "win32" ? "gradlew.bat" : "gradlew",
  );
}

async function inspectJavaHome(javaHome) {
  const javaExecutable = join(
    javaHome,
    "bin",
    platform() === "win32" ? "java.exe" : "java",
  );
  if (!existsSync(javaExecutable)) return null;
  try {
    const result = await runCommand(javaExecutable, ["-version"], {
      capture: true,
    });
    const output = `${result.stdout}\n${result.stderr}`;
    const major = parseJavaMajor(output);
    return major ? { javaHome, javaExecutable, major } : null;
  } catch {
    return null;
  }
}

async function findJava(environment) {
  const candidates = [
    environment.PDT_JAVA_HOME,
    environment.ANDROID_STUDIO_JBR,
    platform() === "win32"
      ? "C:\\Program Files\\Android\\Android Studio\\jbr"
      : "",
    environment.JAVA_HOME,
  ]
    .map(cleanValue)
    .filter(Boolean);

  for (const candidate of Array.from(new Set(candidates))) {
    const inspected = await inspectJavaHome(resolve(candidate));
    if (inspected?.major >= minimumJavaMajor) return inspected;
  }
  return null;
}

function resolveAndroidSdk(environment) {
  const candidates = [
    environment.ANDROID_HOME,
    environment.ANDROID_SDK_ROOT,
    platform() === "win32"
      ? join(homedir(), "AppData", "Local", "Android", "Sdk")
      : join(homedir(), "Android", "Sdk"),
  ]
    .map(cleanValue)
    .filter(Boolean);
  return (
    Array.from(new Set(candidates)).find((candidate) =>
      existsSync(resolve(candidate)),
    ) ?? ""
  );
}

function findAndroidBuildTools(sdkDirectory) {
  const directory = join(sdkDirectory, "build-tools");
  if (!existsSync(directory)) return null;
  const versions = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((left, right) =>
      right.localeCompare(left, undefined, { numeric: true }),
    );

  for (const version of versions) {
    const base = join(directory, version);
    const apksigner = join(
      base,
      platform() === "win32" ? "apksigner.bat" : "apksigner",
    );
    const aapt = join(base, platform() === "win32" ? "aapt.exe" : "aapt");
    if (existsSync(apksigner) && existsSync(aapt)) {
      return { version, apksigner, aapt };
    }
  }
  return null;
}

function readExpectedVersion() {
  const rootPackage = readJson(join(repositoryRoot, "package.json"));
  const versionName = String(rootPackage.version ?? "");
  const versionCode = Number(rootPackage.mobile?.androidVersionCode);
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(versionName)) {
    throw new Error(`Versão SemVer inválida no package.json: ${versionName}`);
  }
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error(
      "package.json > mobile.androidVersionCode deve ser um inteiro positivo.",
    );
  }
  return { versionName, versionCode };
}

function childBuildEnvironment(context) {
  const pathEntries = [
    join(context.java.javaHome, "bin"),
    join(context.sdkDirectory, "platform-tools"),
    process.env.PATH ?? "",
  ];
  return {
    ...process.env,
    APP_ENV: "production",
    EAS_BUILD_PROFILE: "android-apk",
    JAVA_HOME: context.java.javaHome,
    ANDROID_HOME: context.sdkDirectory,
    ANDROID_SDK_ROOT: context.sdkDirectory,
    PATH: pathEntries.filter(Boolean).join(platform() === "win32" ? ";" : ":"),
    PDT_ANDROID_VERSION_NAME: context.version.versionName,
    PDT_ANDROID_VERSION_CODE: String(context.version.versionCode),
    PDT_ANDROID_PROJECT_DIR: androidDirectory,
    ANDROID_RELEASE_STORE_FILE: context.configuration.signing.storeFile,
    ANDROID_RELEASE_STORE_PASSWORD:
      context.configuration.signing.storePassword,
    ANDROID_RELEASE_KEY_ALIAS: context.configuration.signing.keyAlias,
    ANDROID_RELEASE_KEY_PASSWORD:
      context.configuration.signing.keyPassword,
  };
}

function candidateReferenceApk(configuration) {
  if (configuration.referenceApk) {
    return { path: configuration.referenceApk, explicit: true };
  }
  const generatedRelease = join(
    androidAppDirectory,
    "build",
    "outputs",
    "apk",
    "release",
    "app-release.apk",
  );
  return existsSync(generatedRelease)
    ? { path: generatedRelease, explicit: false }
    : null;
}

async function inspectApk(apkPath, buildTools) {
  const [signerResult, badgingResult] = await Promise.all([
    runCommand(
      buildTools.apksigner,
      ["verify", "--verbose", "--print-certs", apkPath],
      { capture: true },
    ),
    runCommand(buildTools.aapt, ["dump", "badging", apkPath], {
      capture: true,
    }),
  ]);
  return {
    signing: parseApkSignerOutput(
      `${signerResult.stdout}\n${signerResult.stderr}`,
    ),
    android: parseAaptBadging(badgingResult.stdout),
  };
}

async function inspectKeystore(context, buildEnvironment) {
  const keytool = join(
    context.java.javaHome,
    "bin",
    platform() === "win32" ? "keytool.exe" : "keytool",
  );
  const keytoolEnvironment = {
    ...buildEnvironment,
    PDT_KEYTOOL_STORE_PASSWORD:
      context.configuration.signing.storePassword,
  };
  const result = await runCommand(
    keytool,
    [
      "-list",
      "-v",
      "-keystore",
      context.configuration.signing.storeFile,
      "-alias",
      context.configuration.signing.keyAlias,
      "-storepass:env",
      "PDT_KEYTOOL_STORE_PASSWORD",
    ],
    { capture: true, env: keytoolEnvironment },
  );
  return parseKeytoolOutput(`${result.stdout}\n${result.stderr}`);
}

async function inspectExpoConfig(buildEnvironment) {
  const expo = localBinary("expo");
  if (!existsSync(expo)) {
    throw new Error("Expo CLI local não encontrado em node_modules.");
  }
  const result = await runCommand(
    expo,
    ["config", "--type", "public", "--json"],
    {
      cwd: mobileDirectory,
      env: buildEnvironment,
      capture: true,
    },
  );
  const jsonStart = result.stdout.indexOf("{");
  if (jsonStart < 0) throw new Error("Expo config não retornou JSON.");
  return JSON.parse(result.stdout.slice(jsonStart));
}

async function inspectAutolinking(buildEnvironment) {
  const autolinking = localBinary("expo-modules-autolinking");
  if (!existsSync(autolinking)) {
    throw new Error("expo-modules-autolinking não encontrado.");
  }
  const result = await runCommand(
    autolinking,
    ["search", "--platform", "android", "--json"],
    { cwd: mobileDirectory, env: buildEnvironment, capture: true },
  );
  return JSON.parse(result.stdout);
}

async function preflight(action) {
  const reporter = createReporter();
  const context = {
    action,
    reporter,
    version: null,
    java: null,
    sdkDirectory: "",
    buildTools: null,
    configuration: loadConfiguration(),
    reference: null,
    expectedCertificateSha256: "",
  };

  const rootPackageLock = join(repositoryRoot, "package-lock.json");
  const mobilePackageLock = join(mobileDirectory, "package-lock.json");
  if (existsSync(rootPackageLock) || existsSync(mobilePackageLock)) {
    reporter.ok("Gerenciador de pacotes", "npm/package-lock");
  } else {
    reporter.error("Gerenciador de pacotes", "package-lock.json não encontrado.");
  }
  reporter.ok("Node.js", process.version);

  try {
    context.version = readExpectedVersion();
    reporter.ok(
      "Versão",
      `${context.version.versionName} (${context.version.versionCode})`,
    );
  } catch (error) {
    reporter.error("Versão", error.message);
  }

  const toolEnvironment = {
    ...process.env,
    ...Object.fromEntries(
      Object.entries(context.configuration.toolEnvironment).filter(
        ([, value]) => Boolean(value),
      ),
    ),
  };
  context.java = await findJava(toolEnvironment);
  if (context.java) {
    reporter.ok("Java", `JDK ${context.java.major}`);
  } else {
    reporter.error(
      "Java",
      `JDK ${minimumJavaMajor} ou superior não encontrado. Configure PDT_JAVA_HOME, ANDROID_STUDIO_JBR ou JAVA_HOME.`,
    );
  }

  context.sdkDirectory = resolveAndroidSdk(toolEnvironment);
  if (context.sdkDirectory) {
    reporter.ok("Android SDK", "localizado");
    const platformDirectory = join(
      context.sdkDirectory,
      "platforms",
      `android-${expectedCompileSdk}`,
    );
    if (existsSync(platformDirectory)) {
      reporter.ok("Android Platform", `API ${expectedCompileSdk}`);
    } else {
      reporter.error(
        "Android Platform",
        `android-${expectedCompileSdk} não está instalado.`,
      );
    }
    context.buildTools = findAndroidBuildTools(context.sdkDirectory);
    if (context.buildTools) {
      reporter.ok("Android Build Tools", context.buildTools.version);
    } else {
      reporter.error(
        "Android Build Tools",
        "apksigner e aapt não foram encontrados.",
      );
    }
  } else {
    reporter.error(
      "Android SDK",
      "configure ANDROID_HOME ou ANDROID_SDK_ROOT.",
    );
  }

  if (existsSync(androidDirectory) && existsSync(gradleWrapper())) {
    reporter.ok("Gradle Wrapper", "projeto Android existente");
  } else {
    reporter.error(
      "Projeto Android",
      "a pasta gerada apps/mobile/android ou o Gradle Wrapper não existe. Não execute prebuild --clean; consulte o guia para a geração inicial controlada.",
    );
  }
  if (existsSync(gradleInitScript)) {
    reporter.ok("Overlay Gradle local", "configurado");
  } else {
    reporter.error("Overlay Gradle local", "init script não encontrado.");
  }

  const nativeModuleFiles = [
    join(
      mobileDirectory,
      "modules",
      "pdt-sync-worker",
      "expo-module.config.json",
    ),
    join(
      mobileDirectory,
      "modules",
      "pdt-sync-worker",
      "android",
      "build.gradle",
    ),
    join(
      mobileDirectory,
      "modules",
      "pdt-sync-worker",
      "android",
      "src",
      "main",
      "AndroidManifest.xml",
    ),
  ];
  if (nativeModuleFiles.every(existsSync)) {
    reporter.ok("Módulo pdt-sync-worker", "fontes Android presentes");
  } else {
    reporter.error(
      "Módulo pdt-sync-worker",
      "arquivos nativos obrigatórios ausentes.",
    );
  }

  if (action === "clean") {
    return context;
  }

  const requiresReleaseSigning = ["check", "apk", "aab"].includes(action);
  const signing = context.configuration.signing;
  const missingSigning = missingSigningProperties(signing);
  if (requiresReleaseSigning && missingSigning.length > 0) {
    reporter.error(
      "Assinatura release",
      `propriedades ausentes: ${missingSigning.join(", ")}.`,
    );
  } else if (requiresReleaseSigning && !existsSync(signing.storeFile)) {
    reporter.error(
      "Assinatura release",
      "o arquivo configurado em PDT_UPLOAD_STORE_FILE não existe.",
    );
  } else if (
    requiresReleaseSigning &&
    /debug\.keystore$/i.test(signing.storeFile)
  ) {
    reporter.error(
      "Assinatura release",
      "debug.keystore não pode assinar uma release.",
    );
  } else if (requiresReleaseSigning) {
    reporter.ok("Keystore release", "arquivo localizado");
    const relativeKeystore = relative(repositoryRoot, signing.storeFile);
    if (
      relativeKeystore &&
      !relativeKeystore.startsWith("..") &&
      !isAbsolute(relativeKeystore)
    ) {
      reporter.warn(
        "Keystore release",
        "o arquivo está dentro do repositório; prefira mantê-lo fora do workspace.",
      );
    }
  }

  if (!context.java || !context.version || !context.sdkDirectory) {
    return context;
  }
  const buildEnvironment = childBuildEnvironment(context);

  try {
    const expoConfig = await inspectExpoConfig(buildEnvironment);
    const expoVersionCode = Number(expoConfig.android?.versionCode);
    const apiUrl = String(expoConfig.extra?.API_URL ?? "");
    const productionApiUrl = String(expoConfig.extra?.PROD_API_URL ?? "");
    if (expoConfig.android?.package !== expectedPackageName) {
      reporter.error(
        "Expo config",
        `package inesperado: ${expoConfig.android?.package ?? "ausente"}.`,
      );
    } else if (
      expoConfig.version !== context.version.versionName ||
      expoVersionCode !== context.version.versionCode
    ) {
      reporter.error(
        "Expo config",
        "version/versionCode divergem do package.json da raiz.",
      );
    } else if (
      expoConfig.extra?.APP_ENV !== "production" ||
      !apiUrl ||
      apiUrl !== productionApiUrl ||
      !apiUrl.startsWith("https://")
    ) {
      reporter.error(
        "Expo config",
        "o perfil local não resolveu a configuração funcional de produção.",
      );
    } else {
      reporter.ok(
        "Expo config",
        `${expectedPackageName}, ambiente production`,
      );
    }
  } catch (error) {
    reporter.error("Expo config", error.message);
  }

  try {
    const modules = await inspectAutolinking(buildEnvironment);
    if (modules["pdt-sync-worker"]?.config?.android) {
      reporter.ok("Autolinking", "pdt-sync-worker encontrado");
    } else {
      reporter.error(
        "Autolinking",
        "pdt-sync-worker não foi resolvido para Android.",
      );
    }
  } catch (error) {
    reporter.error("Autolinking", error.message);
  }

  const expoDoctor = localBinary("expo-doctor");
  if (existsSync(expoDoctor)) {
    try {
      await runCommand(expoDoctor, [], {
        cwd: mobileDirectory,
        env: buildEnvironment,
        capture: true,
      });
      reporter.ok("Expo Doctor", "sem erros");
    } catch (error) {
      reporter.error(
        "Expo Doctor",
        error.stderr?.trim() || error.message,
      );
    }
  } else {
    reporter.warn(
      "Expo Doctor",
      "não está instalado localmente; execute npx expo-doctor antes da release.",
    );
  }

  if (action !== "verify" && existsSync(gradleWrapper())) {
    try {
      const shouldValidateMetadata = missingSigning.length === 0;
      const taskArguments = gradlePreflightTaskArguments(
        shouldValidateMetadata,
        gradleInitScript,
      );
      const tasks = await runCommand(
        gradleWrapper(),
        taskArguments,
        {
          cwd: androidDirectory,
          env: buildEnvironment,
          capture: true,
        },
      );
      const taskOutput = `${tasks.stdout}\n${tasks.stderr}`;
      if (
        ["assembleRelease", "bundleRelease", "clean"].every((task) =>
          taskOutput.includes(task),
        )
      ) {
        reporter.ok("Gradle tasks", "release APK/AAB disponíveis");
        if (shouldValidateMetadata) {
          reporter.ok(
            "Metadados Gradle",
            `${context.version.versionName} (${context.version.versionCode})`,
          );
        }
      } else {
        reporter.error(
          "Gradle tasks",
          "assembleRelease ou bundleRelease não foi encontrado.",
        );
      }
    } catch (error) {
      reporter.error("Gradle Wrapper", conciseCommandError(error));
    }
  }

  if (
    requiresReleaseSigning &&
    missingSigning.length === 0 &&
    existsSync(signing.storeFile) &&
    !/debug\.keystore$/i.test(signing.storeFile)
  ) {
    try {
      const keystore = await inspectKeystore(context, buildEnvironment);
      if (!keystore.certificateSha256) {
        reporter.error(
          "Certificado do keystore",
          "não foi possível obter o SHA-256.",
        );
      } else if (keystore.isDebug) {
        reporter.error(
          "Certificado do keystore",
          "a chave configurada é uma chave Android Debug.",
        );
      } else {
        context.expectedCertificateSha256 =
          context.configuration.expectedCertificateSha256 ||
          keystore.certificateSha256;
        reporter.ok(
          "Certificado do keystore",
          `${keystore.certificateSha256.slice(0, 12)}…`,
        );
      }
    } catch {
      reporter.error(
        "Certificado do keystore",
        "alias ou senha inválidos, ou keystore ilegível.",
      );
    }
  }

  const referenceCandidate = candidateReferenceApk(context.configuration);
  if (!referenceCandidate) {
    if (!context.configuration.expectedCertificateSha256) {
      reporter.error(
        "APK de referência",
        "configure PDT_RELEASE_REFERENCE_APK com uma release oficial já distribuída.",
      );
    } else {
      context.expectedCertificateSha256 =
        context.configuration.expectedCertificateSha256;
      reporter.ok(
        "Certificado esperado",
        `${context.expectedCertificateSha256.slice(0, 12)}…`,
      );
    }
  } else if (!existsSync(referenceCandidate.path)) {
    reporter.error(
      "APK de referência",
      "PDT_RELEASE_REFERENCE_APK não aponta para um arquivo existente.",
    );
  } else if (!context.buildTools) {
    reporter.error(
      "APK de referência",
      "Android Build Tools indisponível para inspeção.",
    );
  } else {
    try {
      const reference = await inspectApk(
        referenceCandidate.path,
        context.buildTools,
      );
      context.reference = {
        path: referenceCandidate.path,
        explicit: referenceCandidate.explicit,
        ...reference,
      };
      if (
        !reference.signing.verified ||
        !reference.signing.certificateSha256
      ) {
        reporter.error(
          "APK de referência",
          "a assinatura não pôde ser validada.",
        );
      } else if (reference.signing.isDebug) {
        reporter.error(
          "APK de referência",
          "o APK informado usa certificado debug.",
        );
      } else if (reference.android.applicationId !== expectedPackageName) {
        reporter.error(
          "APK de referência",
          `package inesperado: ${reference.android.applicationId}.`,
        );
      } else {
        const configuredFingerprint =
          context.configuration.expectedCertificateSha256;
        if (
          configuredFingerprint &&
          configuredFingerprint !== reference.signing.certificateSha256
        ) {
          reporter.error(
            "APK de referência",
            "o certificado diverge de PDT_RELEASE_CERT_SHA256.",
          );
        } else {
          context.expectedCertificateSha256 =
            reference.signing.certificateSha256;
          reporter.ok(
            "APK de referência",
            `${reference.android.versionName} (${reference.android.versionCode}), certificado ${reference.signing.certificateSha256.slice(0, 12)}…`,
          );
        }
      }

      const versionError = compareReleaseVersion(
        context.version,
        reference.android,
      );
      if (versionError && ["check", "apk", "aab"].includes(action)) {
        reporter.error("Versionamento Android", versionError);
      } else if (!versionError) {
        reporter.ok("Versionamento Android", "superior à referência");
      }
    } catch (error) {
      reporter.error("APK de referência", conciseCommandError(error));
    }
  }

  if (
    requiresReleaseSigning &&
    context.expectedCertificateSha256 &&
    missingSigning.length === 0 &&
    existsSync(signing.storeFile)
  ) {
    try {
      const keystore = await inspectKeystore(context, buildEnvironment);
      if (
        keystore.certificateSha256 !== context.expectedCertificateSha256
      ) {
        reporter.error(
          "Compatibilidade de atualização",
          "o certificado do keystore difere do APK oficial. O Android rejeitaria a atualização.",
        );
      } else {
        reporter.ok(
          "Compatibilidade de atualização",
          "certificados coincidem",
        );
      }
    } catch {
      // O erro específico já foi registrado na inspeção do keystore.
    }
  }

  return context;
}

function assertPreflight(context) {
  if (context.reporter.errors.length === 0) return;
  throw new Error(
    `Preflight bloqueou a operação com ${context.reporter.errors.length} erro(s).`,
  );
}

async function sha256File(path) {
  const hash = createHash("sha256");
  await new Promise((resolvePromise, rejectPromise) => {
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", rejectPromise);
    stream.on("end", resolvePromise);
  });
  return hash.digest("hex");
}

function locateArtifact(kind) {
  const base =
    kind === "apk"
      ? join(androidAppDirectory, "build", "outputs", "apk", "release")
      : join(androidAppDirectory, "build", "outputs", "bundle", "release");
  const extension = kind === "apk" ? ".apk" : ".aab";
  if (!existsSync(base)) {
    throw new Error(`Diretório de saída ${relative(repositoryRoot, base)} ausente.`);
  }
  const files = readdirSync(base)
    .filter((name) => extname(name).toLowerCase() === extension)
    .map((name) => join(base, name));
  if (files.length !== 1) {
    throw new Error(
      `Esperado exatamente um artefato ${extension} release; encontrados ${files.length}.`,
    );
  }
  if (/debug/i.test(basename(files[0]))) {
    throw new Error("Um artefato debug nunca pode ser publicado como release.");
  }
  return files[0];
}

async function verifyApk(apkPath, context) {
  const inspected = await inspectApk(apkPath, context.buildTools);
  const failures = [];
  if (!inspected.signing.verified) failures.push("APK não está assinado");
  if (inspected.signing.isDebug) failures.push("certificado debug");
  if (
    context.expectedCertificateSha256 &&
    inspected.signing.certificateSha256 !==
      context.expectedCertificateSha256
  ) {
    failures.push("certificado diferente da release oficial");
  }
  if (inspected.android.applicationId !== expectedPackageName) {
    failures.push(`package ${inspected.android.applicationId}`);
  }
  if (inspected.android.versionName !== context.version.versionName) {
    failures.push(`versionName ${inspected.android.versionName}`);
  }
  if (inspected.android.versionCode !== context.version.versionCode) {
    failures.push(`versionCode ${inspected.android.versionCode}`);
  }
  if (inspected.android.debuggable) failures.push("APK debuggable");
  if (!inspected.android.architectures.includes("arm64-v8a")) {
    failures.push("arquitetura arm64-v8a ausente");
  }
  if (failures.length > 0) {
    throw new Error(`APK release inválido: ${failures.join("; ")}.`);
  }
  return inspected;
}

async function verifyAab(aabPath, context, buildEnvironment) {
  const jarsigner = join(
    context.java.javaHome,
    "bin",
    platform() === "win32" ? "jarsigner.exe" : "jarsigner",
  );
  await runCommand(jarsigner, ["-verify", "-strict", aabPath], {
    env: buildEnvironment,
    capture: true,
  });
  const keytool = join(
    context.java.javaHome,
    "bin",
    platform() === "win32" ? "keytool.exe" : "keytool",
  );
  const result = await runCommand(
    keytool,
    ["-printcert", "-jarfile", aabPath],
    { env: buildEnvironment, capture: true },
  );
  const certificate = parseKeytoolOutput(
    `${result.stdout}\n${result.stderr}`,
  );
  if (
    !certificate.certificateSha256 ||
    certificate.isDebug ||
    (context.expectedCertificateSha256 &&
      certificate.certificateSha256 !==
        context.expectedCertificateSha256)
  ) {
    throw new Error("AAB não usa o certificado release esperado.");
  }
  return { signing: certificate };
}

async function copyArtifact(source, context, extension) {
  const outputDirectory = join(mobileDirectory, "dist", "android");
  mkdirSync(outputDirectory, { recursive: true });
  const filename = artifactFilename(
    context.version.versionName,
    context.version.versionCode,
    extension,
  );
  const destination = join(outputDirectory, filename);
  copyFileSync(source, destination);
  const sha256 = await sha256File(destination);
  writeFileSync(`${destination}.sha256`, `${sha256}  ${filename}\n`, "utf8");
  return {
    path: destination,
    sha256,
    sizeBytes: statSync(destination).size,
  };
}

async function build(kind) {
  const context = await preflight(kind);
  assertPreflight(context);
  const buildEnvironment = childBuildEnvironment(context);
  const task = kind === "apk" ? ":app:assembleRelease" : ":app:bundleRelease";
  console.log(`\n[BUILD] Gradle ${task}`);
  await runCommand(
    gradleWrapper(),
    [
      task,
      "--init-script",
      gradleInitScript,
      "--console=plain",
    ],
    {
      cwd: androidDirectory,
      env: buildEnvironment,
    },
  );

  const source = locateArtifact(kind);
  const verification =
    kind === "apk"
      ? await verifyApk(source, context)
      : await verifyAab(source, context, buildEnvironment);
  const copied = await copyArtifact(source, context, kind);

  console.log("\n[OK] Artefato release validado");
  console.log(`Versão: ${context.version.versionName}`);
  console.log(`versionCode: ${context.version.versionCode}`);
  console.log(`Arquivo: ${copied.path}`);
  console.log(
    `Tamanho: ${(copied.sizeBytes / 1024 / 1024).toFixed(2)} MiB`,
  );
  console.log(`SHA-256: ${copied.sha256}`);
  console.log(
    `Certificado: ${verification.signing.certificateSha256.slice(0, 12)}…`,
  );
  console.log(
    "Próximo passo: publique manualmente o arquivo na tela Configurações > Mobile > Versoes Mobile usando a mesma versão e versionCode.",
  );
}

async function cleanAndroid() {
  const context = await preflight("clean");
  const infrastructureErrors = context.reporter.errors.filter(
    (error) =>
      error.startsWith("Java:") ||
      error.startsWith("Android SDK:") ||
      error.startsWith("Projeto Android:") ||
      error.startsWith("Gradle Wrapper:"),
  );
  if (infrastructureErrors.length > 0) {
    throw new Error("Não foi possível validar o ambiente para executar clean.");
  }
  const environment = childBuildEnvironment(context);
  await runCommand(gradleWrapper(), ["clean", "--console=plain"], {
    cwd: androidDirectory,
    env: environment,
  });
}

async function verifyExisting(apkArgument) {
  const apkPath = apkArgument ? expandLocalPath(apkArgument) : locateArtifact("apk");
  if (!existsSync(apkPath) || extname(apkPath).toLowerCase() !== ".apk") {
    throw new Error("Informe um arquivo APK existente.");
  }
  const context = await preflight("verify");
  assertPreflight(context);
  const result = await verifyApk(apkPath, context);
  const sha256 = await sha256File(apkPath);
  console.log(`[OK] APK verificado: ${apkPath}`);
  console.log(
    `Package: ${result.android.applicationId}; versão ${result.android.versionName} (${result.android.versionCode})`,
  );
  console.log(`SHA-256: ${sha256}`);
  console.log(
    `Certificado: ${result.signing.certificateSha256.slice(0, 12)}…`,
  );
}

export async function main(argv = process.argv.slice(2)) {
  const [action, argument] = argv;
  if (!["check", "apk", "aab", "clean", "verify"].includes(action)) {
    throw new Error(
      "Uso: build-android-local.mjs check|apk|aab|clean|verify [arquivo.apk]",
    );
  }
  if (action === "check") {
    const context = await preflight(action);
    assertPreflight(context);
    console.log("\n[OK] Ambiente pronto para build Android release.");
    return;
  }
  if (action === "apk" || action === "aab") {
    await build(action);
    return;
  }
  if (action === "clean") {
    await cleanAndroid();
    return;
  }
  await verifyExisting(argument);
}

const isDirectExecution =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  main().catch((error) => {
    console.error(`\n[ERRO] ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  });
}
