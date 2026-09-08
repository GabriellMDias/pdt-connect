import Constants from 'expo-constants';

type ExpoExtra = {
  APP_ENV?: string;
  API_URL?: string;
  PROD_API_URL?: string;
};

const PRODUCTION_API_URL = 'https://connect.pilardaterra.com.br/api';
const ANDROID_EMULATOR_API_URL = 'http://10.0.2.2:4495/api';

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

const extra = (Constants.expoConfig?.extra ?? {}) as ExpoExtra;
const appEnvironment =
  String(extra.APP_ENV ?? '').toLowerCase() === 'production'
    ? 'production'
    : 'development';

export const ENV = Object.freeze({
  APP_ENV: appEnvironment,
  API_URL: normalizeBaseUrl(
    extra.API_URL ??
      (appEnvironment === 'production'
        ? PRODUCTION_API_URL
        : ANDROID_EMULATOR_API_URL),
  ),
  PROD_API_URL: normalizeBaseUrl(extra.PROD_API_URL ?? PRODUCTION_API_URL),
  IS_PRODUCTION: appEnvironment === 'production',
});
