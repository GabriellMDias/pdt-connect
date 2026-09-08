import type { ConfigContext, ExpoConfig } from "expo/config";

const rootPackageJson = require("../../package.json");

const PRODUCTION_API_URL = "https://connect.pilardaterra.com.br/api";
const ANDROID_EMULATOR_API_URL = "http://10.0.2.2:4495/api";

function resolveAppEnvironment(): "development" | "production" {
  const rawEnvironment = String(process.env.APP_ENV ?? "").toLowerCase();
  if (rawEnvironment === "production") return "production";
  if (rawEnvironment === "development") return "development";

  return String(process.env.EAS_BUILD_PROFILE ?? "").toLowerCase() ===
    "production"
    ? "production"
    : "development";
}

function resolveApiUrl(environment: "development" | "production"): string {
  if (environment === "production") return PRODUCTION_API_URL;

  return (
    process.env.PDT_DISPLAY_API_URL ??
    process.env.API_URL ??
    process.env.EXPO_PUBLIC_API_URL ??
    ANDROID_EMULATOR_API_URL
  )
    .trim()
    .replace(/\/+$/, "");
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const baseConfig = config as ExpoConfig;
  const environment = resolveAppEnvironment();
  const version = String(
    rootPackageJson.version ?? baseConfig.version ?? "1.0.0",
  );
  const versionCode = Number(
    rootPackageJson.display?.androidVersionCode ??
      baseConfig.android?.versionCode ??
      1,
  );

  return {
    ...baseConfig,
    version,
    android: {
      ...baseConfig.android,
      versionCode,
      permissions: Array.from(
        new Set([
          ...(baseConfig.android?.permissions ?? []),
          "android.permission.REQUEST_INSTALL_PACKAGES",
        ]),
      ),
    },
    extra: {
      ...baseConfig.extra,
      APP_ENV: environment,
      API_URL: resolveApiUrl(environment),
      PROD_API_URL: PRODUCTION_API_URL,
      APP_VERSION_NAME: version,
      APP_BUILD_NUMBER: versionCode,
    },
    plugins: [...(baseConfig.plugins ?? []), "expo-video"],
  };
};
