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
  resolve,
} from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import {
  normalizeFingerprint,
  parseAaptBadging,
  parseApkSignerOutput,
  parseJavaMajor,
  parseKeyValueFile,
  parseKeytoolOutput,
} from "../../mobile/scripts/build-android-local.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const displayDirectory = resolve(scriptDirectory, "..");
const repositoryRoot = resolve(displayDirectory, "..", "..");
const androidDirectory = join(displayDirectory, "android");
const overlay = join(scriptDirectory, "android-release.init.gradle");
const expectedPackage = "com.gabrielmdias.pdtdisplay";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readValues(path) {
  return existsSync(path) ? parseKeyValueFile(readFileSync(path, "utf8")) : {};
}

function clean(value) {
  return typeof value === "string"
    ? value.trim().replace(/^(['"])(.*)\1$/, "$2")
    : "";
}

function first(...values) {
  return values.map(clean).find(Boolean) ?? "";
}

function localPath(value) {
  const expanded = clean(value)
    .replace(/^~(?=[/\\])/, homedir())
    .replace(/%USERPROFILE%/gi, homedir());
  return isAbsolute(expanded)
    ? resolve(expanded)
    : resolve(repositoryRoot, expanded);
}

export function displayArtifactFilename(versionName, versionCode) {
  const safeVersion = String(versionName).replace(/[^0-9A-Za-z._-]/g, "-");
  return `pdt-display-${safeVersion}-${versionCode}-release.apk`;
}

export function compareDisplayReleaseVersion(currentCode, referenceCode) {
  if (!Number.isSafeInteger(referenceCode) || referenceCode < 1) return null;
  return currentCode > referenceCode
    ? null
    : `versionCode ${currentCode} deve ser maior que a release de referência (${referenceCode}).`;
}

export function resolveDisplayVersion(rootPackage) {
  const versionName = String(rootPackage.version ?? "");
  const versionCode = Number(rootPackage.display?.androidVersionCode);
  if (
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      versionName,
    )
  ) {
    throw new Error(
      `Versão inválida no package.json: ${versionName || "ausente"}.`,
    );
  }
  if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
    throw new Error(
      "package.json > display.androidVersionCode deve ser inteiro positivo.",
    );
  }
  return { versionName, versionCode };
}

function configuration() {
  const rootEnv = readValues(join(repositoryRoot, ".env"));
  const localEnv = readValues(join(displayDirectory, ".env.production.local"));
  const gradle = readValues(join(homedir(), ".gradle", "gradle.properties"));
  const source = (name) =>
    first(process.env[name], gradle[name], localEnv[name], rootEnv[name]);
  return {
    signing: {
      storeFile: source("PDT_DISPLAY_UPLOAD_STORE_FILE")
        ? localPath(source("PDT_DISPLAY_UPLOAD_STORE_FILE"))
        : "",
      storePassword: source("PDT_DISPLAY_UPLOAD_STORE_PASSWORD"),
      keyAlias: source("PDT_DISPLAY_UPLOAD_KEY_ALIAS"),
      keyPassword: source("PDT_DISPLAY_UPLOAD_KEY_PASSWORD"),
    },
    referenceApk: source("PDT_DISPLAY_RELEASE_REFERENCE_APK")
      ? localPath(source("PDT_DISPLAY_RELEASE_REFERENCE_APK"))
      : "",
    certificate: normalizeFingerprint(
      source("PDT_DISPLAY_RELEASE_CERT_SHA256"),
    ),
    javaHome: source("PDT_DISPLAY_JAVA_HOME"),
    androidHome: first(source("ANDROID_HOME"), source("ANDROID_SDK_ROOT")),
  };
}

function invoke(command, args, options = {}) {
  const windowsScript =
    platform() === "win32" &&
    [".bat", ".cmd"].includes(extname(command).toLowerCase());
  const executable = windowsScript
    ? (process.env.ComSpec ?? "cmd.exe")
    : command;
  const executableArgs = windowsScript
    ? ["/d", "/s", "/c", command, ...args]
    : args;
  const result = spawnSync(executable, executableArgs, {
    cwd: options.cwd ?? repositoryRoot,
    env: options.env ?? process.env,
    encoding: "utf8",
    windowsHide: true,
    stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (result.error || result.status !== 0) {
    const detail = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim();
    throw new Error(
      detail.split(/\r?\n/).filter(Boolean).at(-1) ||
        result.error?.message ||
        `${basename(command)} falhou.`,
    );
  }
  return `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
}

function resolveJava(config) {
  const candidates = [
    config.javaHome,
    platform() === "win32"
      ? join(
          process.env.ProgramFiles ?? "C:\\Program Files",
          "Android",
          "Android Studio",
          "jbr",
        )
      : null,
    process.env.JAVA_HOME,
  ].filter(Boolean);
  for (const candidate of candidates) {
    const java = join(
      candidate,
      "bin",
      platform() === "win32" ? "java.exe" : "java",
    );
    if (!existsSync(java)) continue;
    const output = invoke(java, ["-version"], { capture: true });
    const major = parseJavaMajor(output);
    if (major && major >= 17) return { home: candidate, major };
  }
  throw new Error("JDK 17+ não encontrado. Configure PDT_DISPLAY_JAVA_HOME.");
}

function resolveBuildTools(config) {
  const sdk = config.androidHome
    ? localPath(config.androidHome)
    : platform() === "win32"
      ? join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk")
      : "";
  const root = join(sdk, "build-tools");
  if (!existsSync(root)) throw new Error("Android Build Tools não encontrado.");
  const versions = readdirSync(root).sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true }),
  );
  for (const version of versions) {
    const directory = join(root, version);
    const aapt = join(directory, platform() === "win32" ? "aapt.exe" : "aapt");
    const apksigner = join(
      directory,
      platform() === "win32" ? "apksigner.bat" : "apksigner",
    );
    if (existsSync(aapt) && existsSync(apksigner)) return { aapt, apksigner };
  }
  throw new Error("aapt e apksigner não foram encontrados.");
}

function inspectApk(path, tools) {
  const android = parseAaptBadging(
    invoke(tools.aapt, ["dump", "badging", path], { capture: true }),
  );
  const signing = parseApkSignerOutput(
    invoke(tools.apksigner, ["verify", "--verbose", "--print-certs", path], {
      capture: true,
    }),
  );
  return { android, signing };
}

function sha256(path) {
  return new Promise((resolveHash, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolveHash(hash.digest("hex")));
  });
}

function context() {
  const config = configuration();
  const version = resolveDisplayVersion(
    readJson(join(repositoryRoot, "package.json")),
  );
  const java = resolveJava(config);
  const tools = resolveBuildTools(config);
  const missing = Object.entries(config.signing)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length)
    throw new Error(
      `Assinatura do PDT Display incompleta: ${missing.join(", ")}.`,
    );
  if (!existsSync(config.signing.storeFile))
    throw new Error("Keystore do PDT Display não encontrado.");
  if (/debug\.keystore$/i.test(config.signing.storeFile))
    throw new Error("debug.keystore não pode assinar o PDT Display.");

  const keytool = join(
    java.home,
    "bin",
    platform() === "win32" ? "keytool.exe" : "keytool",
  );
  const keyInfo = parseKeytoolOutput(
    invoke(
      keytool,
      [
        "-list",
        "-v",
        "-keystore",
        config.signing.storeFile,
        "-alias",
        config.signing.keyAlias,
        "-storepass",
        config.signing.storePassword,
      ],
      { capture: true },
    ),
  );
  if (!keyInfo.certificateSha256 || keyInfo.isDebug)
    throw new Error(
      "Keystore do PDT Display não possui certificado de produção válido.",
    );

  let expectedCertificate = config.certificate;
  if (config.referenceApk) {
    if (!existsSync(config.referenceApk))
      throw new Error("APK de referência do PDT Display não encontrado.");
    const reference = inspectApk(config.referenceApk, tools);
    if (
      !reference.signing.verified ||
      reference.signing.isDebug ||
      reference.android.applicationId !== expectedPackage
    ) {
      throw new Error("APK de referência do PDT Display é inválido.");
    }
    const versionError = compareDisplayReleaseVersion(
      version.versionCode,
      reference.android.versionCode,
    );
    if (versionError) throw new Error(versionError);
    expectedCertificate ||= reference.signing.certificateSha256;
  }
  if (!expectedCertificate) {
    throw new Error(
      "Configure PDT_DISPLAY_RELEASE_REFERENCE_APK ou PDT_DISPLAY_RELEASE_CERT_SHA256 antes da release.",
    );
  }
  if (keyInfo.certificateSha256 !== expectedCertificate) {
    throw new Error(
      "O certificado configurado difere da identidade de produção do PDT Display.",
    );
  }

  const env = {
    ...process.env,
    JAVA_HOME: java.home,
    APP_ENV: "production",
    EAS_BUILD_PROFILE: "production",
    NODE_ENV: "production",
    PDT_DISPLAY_ANDROID_PROJECT_DIR: androidDirectory,
    PDT_DISPLAY_ANDROID_VERSION_NAME: version.versionName,
    PDT_DISPLAY_ANDROID_VERSION_CODE: String(version.versionCode),
    ANDROID_RELEASE_STORE_FILE: config.signing.storeFile,
    ANDROID_RELEASE_STORE_PASSWORD: config.signing.storePassword,
    ANDROID_RELEASE_KEY_ALIAS: config.signing.keyAlias,
    ANDROID_RELEASE_KEY_PASSWORD: config.signing.keyPassword,
  };
  return { config, version, java, tools, expectedCertificate, env };
}

function validateExpoConfig(ctx) {
  const expoCli = join(displayDirectory, "node_modules", "expo", "bin", "cli");
  const output = invoke(process.execPath, [expoCli, "config", "--json"], {
    cwd: displayDirectory,
    env: ctx.env,
    capture: true,
  });
  const config = JSON.parse(output.trim());
  if (
    config.android?.package !== expectedPackage ||
    config.version !== ctx.version.versionName ||
    Number(config.android?.versionCode) !== ctx.version.versionCode ||
    config.extra?.APP_ENV !== "production" ||
    !String(config.extra?.API_URL ?? "").startsWith("https://")
  ) {
    throw new Error(
      "Configuração Expo de produção não corresponde à versão esperada.",
    );
  }
}

function preflight() {
  if (!existsSync(androidDirectory) || !existsSync(overlay)) {
    throw new Error("Projeto Android/overlay do PDT Display não encontrado.");
  }
  const ctx = context();
  validateExpoConfig(ctx);
  const gradle = join(
    androidDirectory,
    platform() === "win32" ? "gradlew.bat" : "gradlew",
  );
  invoke(
    gradle,
    [
      ":app:tasks",
      "--all",
      ":app:validatePdtDisplayReleaseMetadata",
      "--init-script",
      overlay,
      "--console=plain",
    ],
    { cwd: androidDirectory, env: ctx.env, capture: true },
  );
  console.log(
    `[OK] PDT Display ${ctx.version.versionName} (${ctx.version.versionCode})`,
  );
  console.log(`[OK] JDK ${ctx.java.major}; assinatura de produção validada.`);
  return { ...ctx, gradle };
}

function verifyApk(path, ctx) {
  const inspected = inspectApk(path, ctx.tools);
  const errors = [];
  if (!inspected.signing.verified) errors.push("APK não assinado");
  if (inspected.signing.isDebug) errors.push("certificado debug");
  if (inspected.signing.certificateSha256 !== ctx.expectedCertificate)
    errors.push("certificado divergente");
  if (inspected.android.applicationId !== expectedPackage)
    errors.push(`package ${inspected.android.applicationId}`);
  if (inspected.android.versionName !== ctx.version.versionName)
    errors.push(`versionName ${inspected.android.versionName}`);
  if (inspected.android.versionCode !== ctx.version.versionCode)
    errors.push(`versionCode ${inspected.android.versionCode}`);
  if (inspected.android.debuggable) errors.push("APK debuggable");
  if (!inspected.android.architectures.includes("arm64-v8a"))
    errors.push("arm64-v8a ausente");
  if (errors.length)
    throw new Error(`APK release inválido: ${errors.join("; ")}.`);
  return inspected;
}

async function build() {
  const expoCli = join(displayDirectory, "node_modules", "expo", "bin", "cli");
  const initial = context();
  invoke(process.execPath, [expoCli, "prebuild", "--platform", "android"], {
    cwd: displayDirectory,
    env: initial.env,
  });
  const ctx = preflight();
  invoke(
    ctx.gradle,
    [":app:assembleRelease", "--init-script", overlay, "--console=plain"],
    {
      cwd: androidDirectory,
      env: ctx.env,
    },
  );
  const source = join(
    androidDirectory,
    "app",
    "build",
    "outputs",
    "apk",
    "release",
    "app-release.apk",
  );
  if (!existsSync(source)) throw new Error("Gradle não gerou app-release.apk.");
  const inspected = verifyApk(source, ctx);
  const outputDirectory = join(displayDirectory, "dist", "android");
  mkdirSync(outputDirectory, { recursive: true });
  const destination = join(
    outputDirectory,
    displayArtifactFilename(ctx.version.versionName, ctx.version.versionCode),
  );
  copyFileSync(source, destination);
  const digest = await sha256(destination);
  writeFileSync(
    `${destination}.sha256`,
    `${digest}  ${basename(destination)}\n`,
    "utf8",
  );
  console.log("\n[OK] APK release do PDT Display validada");
  console.log(`Versão: ${ctx.version.versionName}`);
  console.log(`versionCode: ${ctx.version.versionCode}`);
  console.log(`Arquivo: ${destination}`);
  console.log(
    `Tamanho: ${(statSync(destination).size / 1024 / 1024).toFixed(2)} MiB`,
  );
  console.log(`SHA-256: ${digest}`);
  console.log(
    `Certificado: ${inspected.signing.certificateSha256.slice(0, 12)}…`,
  );
}

async function verify(pathArgument) {
  const ctx = context();
  const path = pathArgument
    ? localPath(pathArgument)
    : join(
        androidDirectory,
        "app",
        "build",
        "outputs",
        "apk",
        "release",
        "app-release.apk",
      );
  if (!existsSync(path))
    throw new Error("Informe um APK existente para verificação.");
  verifyApk(path, ctx);
  console.log(`[OK] APK PDT Display verificada: ${path}`);
}

export async function main(args = process.argv.slice(2)) {
  const [action, argument] = args;
  if (action === "check") return void preflight();
  if (action === "apk") return void (await build());
  if (action === "verify") return void (await verify(argument));
  throw new Error("Use check, apk ou verify [arquivo.apk].");
}

const direct =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (direct) {
  main().catch((error) => {
    console.error(
      `[display-release] ${error instanceof Error ? error.message : error}`,
    );
    process.exitCode = 1;
  });
}
