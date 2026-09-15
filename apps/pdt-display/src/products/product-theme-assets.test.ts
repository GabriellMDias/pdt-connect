import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { URL as NodeUrl, fileURLToPath } from "node:url";

const THEME_HEADER_FILES = [
  "default.jpg",
  "bakery.jpg",
  "rotisserie.jpg",
  "produce.jpg",
  "butchery.jpg",
] as const;

test("Web e Android usam cópias binariamente idênticas das imagens temáticas", () => {
  for (const fileName of THEME_HEADER_FILES) {
    const androidAsset = readFileSync(
      fileURLToPath(
        new NodeUrl(`../../assets/theme-headers/${fileName}`, import.meta.url),
      ),
    );
    const webAsset = readFileSync(
      fileURLToPath(
        new NodeUrl(
          `../../../web/public/display-theme-headers/${fileName}`,
          import.meta.url,
        ),
      ),
    );

    assert.equal(
      androidAsset.equals(webAsset),
      true,
      `O asset ${fileName} divergiu entre apps/pdt-display e apps/web.`,
    );
  }
});
