const { getDefaultConfig } = require("expo/metro-config");
const { resolve } = require("node:path");

const config = getDefaultConfig(__dirname);
config.watchFolders.push(resolve(__dirname, "../../.pnpm"));

module.exports = config;
