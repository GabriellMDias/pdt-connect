const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const PORTRAIT_FEATURE = 'android.hardware.screen.portrait';
const TV_BANNER_RESOURCE = '@drawable/tv_banner';
const TV_BANNER_XML = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item>
    <shape android:shape="rectangle">
      <solid android:color="#00553B" />
    </shape>
  </item>
  <item
    android:width="154dp"
    android:height="154dp"
    android:gravity="center">
    <bitmap
      android:src="@drawable/tv_icon"
      android:gravity="fill" />
  </item>
</layer-list>
`;

module.exports = function withAndroidTVScreenFeatures(config) {
  const configWithManifest = withAndroidManifest(config, (androidConfig) => {
    const manifest = androidConfig.modResults.manifest;
    const features = manifest['uses-feature'] ?? [];
    const portraitFeature = features.find(
      (feature) => feature.$?.['android:name'] === PORTRAIT_FEATURE,
    );

    if (portraitFeature) {
      portraitFeature.$['android:required'] = 'false';
    } else {
      features.push({
        $: {
          'android:name': PORTRAIT_FEATURE,
          'android:required': 'false',
        },
      });
    }

    manifest['uses-feature'] = features;

    const application = manifest.application?.[0];
    if (application?.$) {
      application.$['android:banner'] = TV_BANNER_RESOURCE;
    }

    return androidConfig;
  });

  return withDangerousMod(configWithManifest, [
    'android',
    async (androidConfig) => {
      const drawableDirectory = path.join(
        androidConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'drawable',
      );
      await mkdir(drawableDirectory, { recursive: true });
      await writeFile(path.join(drawableDirectory, 'tv_banner.xml'), TV_BANNER_XML);
      return androidConfig;
    },
  ]);
};
