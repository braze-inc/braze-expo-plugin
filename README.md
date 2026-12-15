<p align="center">
  <img width="480" src=".github/assets/logo-light.png#gh-light-mode-only" />
  <img width="480" src=".github/assets/logo-dark.png#gh-dark-mode-only" />
</p>

# Braze Expo Plugin [![latest](https://img.shields.io/github/v/tag/braze-inc/braze-expo-plugin?label=latest%20release&color=300266)](https://github.com/braze-inc/braze-expo-plugin/releases)

- [Braze User Guide](https://www.braze.com/docs/user_guide/introduction/ "Braze User Guide")
- [Braze Developer Guide](https://www.braze.com/docs/developer_guide/sdk_integration/?sdktab=react%20native "Braze Developer Guide")

## Quickstart

``` shell
npm install @braze/react-native-sdk
npx expo install @braze/expo-plugin
```

``` json
// app.json
{
  "expo": {
    "plugins": [
      [
        "@braze/expo-plugin",
        {}
      ],
    ]
  }
}
```

``` shell
npx expo prebuild
```

``` typescript
import { Platform } from "react-native";
import Braze from "@braze/react-native-sdk";

// Initialize the Braze SDK at runtime with the relevant credentials.
const apiKey = Platform.select({
  android: "YOUR-ANDROID-API-KEY",
  ios: "YOUR-IOS-API-KEY",
}) ?? "";

Braze.initialize(apiKey, "YOUR-SDK-ENDPOINT");

Braze.changeUser("Jane Doe")
```

See [the Braze Developer Guide](https://www.braze.com/docs/developer_guide/sdk_integration/?sdktab=react%20native) for advanced integration options.

## iOS Push Extensions

Set `enableBrazeIosRichPush` to add a Notification Service Extension for rich push. Set `enableBrazeIosPushStories` and `iosPushStoryAppGroup` to add a Notification Content Extension for push stories.

During prebuild the plugin creates the extension targets and links the Braze Swift SDK products they need from the [Braze Swift SDK](https://github.com/braze-inc/braze-swift-sdk) Swift package. It does not add pods to the Podfile.

- The package version range matches the Braze Swift SDK version used by the installed Braze React Native SDK, up to the next minor version.
- Xcode resolves the package during the build, so the first build needs network access.
- Running prebuild again does not add the package a second time.
- Extension pods added to the Podfile by earlier plugin versions are removed.

## Version Support

> [!NOTE]
> This SDK has been tested with Expo version **58.0.19**.

| Braze Expo Plugin | Braze React Native SDK |
| ----------------- | ---------------------- |
| >=7.0.0           | >= 25.0.0              |
| >=6.0.0           | >= 24.0.0              |
| >=5.0.0           | >= 19.2.0              |
| >=4.0.0           | >= 19.1.0              |
| >=3.0.0           | >= 13.1.0              |
| >=2.0.0           | >= 8.3.0               |
| >=1.1.0           | >= 2.1.0               |
| 1.0.0 - 1.0.1     | >= 2.0.2               |
| <= 0.6.0          | 1.38.0 - 1.41.0        |


## Contact

If you have questions, please contact Braze Technical Support for assistance.
