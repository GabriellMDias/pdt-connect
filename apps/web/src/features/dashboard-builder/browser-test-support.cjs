const { readFileSync } = require("node:fs");
const path = require("node:path");
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");

// Exercise the actual application utilities, including overflow/flex constraints.
// Handwritten partial Tailwind substitutes hide layout and hit-testing regressions.
async function dashboardTestDocument(extraCss = "") {
  const webRoot = path.resolve(__dirname, "../../..");
  const cssPath = path.join(webRoot, "src/index.css");
  const css = await postcss([tailwind({ base: webRoot })]).process(
    readFileSync(cssPath, "utf8"),
    { from: cssPath },
  );
  return `<style>${css.css}body{margin:0;font:14px Arial;color:white}#root{height:calc(100dvh - 56px);margin:48px 8px 8px 72px}${extraCss}</style><div id="root"></div>`;
}

module.exports = { dashboardTestDocument };
