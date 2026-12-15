## 7.0.0

##### Breaking
- Requires Braze React Native SDK [25.0.0](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/25.0.0) or newer, which imports Braze Swift SDK 20.0.0 through Swift Package Manager.
- Removes the `iosUseUUIDAsDeviceId` configuration.
  - Braze Swift SDK 20.0.0 removed `Braze.Configuration.useUUIDAsDeviceId` and always uses a randomly generated UUID as the device ID.
- The `BrazeExpoRichPush` and `BrazeExpoPushStories` extension targets now link `BrazeNotificationService` and `BrazePushStory` from the `braze-swift-sdk` Swift package instead of CocoaPods.
  - The package uses the Braze Swift SDK version pinned by `@braze/react-native-sdk`, up to the next minor version, so the extensions and the app resolve the same version.
  - The plugin no longer adds extension pods to the Podfile, and removes the extension targets that earlier versions added.
  - Run `npx expo prebuild --clean` after upgrading.
- Requires apps to compile with Kotlin 2.3 or newer on Android.
  - Braze React Native SDK 25.0.0 uses Braze Android SDK 45, which is built with Kotlin 2.4.

##### Added
- Adds a `Package.swift` so the Braze adapter module builds in apps that use Expo's experimental Swift Package Manager autolinking.
  - This works with the Expo setups that support Swift Package Manager today. Expo's support is still a preview and may change.
  - The manifest uses the Braze Swift SDK version pinned by Braze React Native SDK 25.0.0, up to the next minor version.

##### Changed
- Updates the sample app to use Braze React Native SDK [`25.0.0`](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/25.0.0).
- Sets the Kotlin version of the sample app to 2.3.20 with `expo-build-properties`.

## 6.0.0

##### Breaking
- Requires `expo` 57.0.23 or newer. Earlier Expo SDK versions do not include the scene delegate base class that this version depends on.
- Requires Braze React Native SDK [24.0.0](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/24.0.0) or newer, which adds `populateInitialPayloadFromNotificationResponse:`.
  - This version also raises the minimum iOS version to 15.0.

##### Fixed
- Fixes an iOS issue where `Braze.getInitialPushPayload()` returned `null` on a cold start from a push tap when the app uses the UIKit scene life cycle.

## 5.2.1

##### Fixed
- Fixes an Android [issue](https://github.com/braze-inc/braze-expo-plugin/pull/50) where Gradle configuration failed on Android Gradle Plugin 9+ with built-in Kotlin enabled. AGP 8 and older are unchanged.
- Fixes missing TypeScript types in `ConfigProps` for the Android props `androidPushNotificationHtmlRenderingEnabled`, `androidNotificationSmallIcon`, `androidNotificationLargeIcon`, `androidNotificationAccentColor`, `androidFirebaseMessagingFallbackServiceEnabled`, and `androidFirebaseMessagingFallbackServiceClasspath`.

##### Changed
- Adds the following features to the sample app: an in-app messages section, SDK status, logout, and unregister push actions. This now matches the Braze React Native SDK sample app.
- Updates the sample app to use Braze React Native SDK [`24.0.0`](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/24.0.0).

## 5.2.0

##### Added
- Updates the sample app to use [Expo SDK 56](https://expo.dev/changelog/sdk-56).

## 5.1.0

#### Added
- Configures iOS push entitlement automatically if `enableBrazeIosPush`, `enableBrazeIosRichPush`, or `enableBrazeIosPushStories` is true.
  - Adds `iosPushEntitlementsMode` configuration to set the environment for iOS push notifications. Defaults to `development`.

## 5.0.0

##### Breaking
- This version requires [`19.2.0`](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/19.2.0) of the Braze React Native SDK.

##### Added
- Adds support for runtime SDK initialization via `Braze.initialize(apiKey, endpoint)` from JavaScript.
  - On iOS, the Expo adapter now uses `BrazeReactInitializer.configure` for delayed initialization when no compile-time credentials are provided.
  - On Android, `com_braze_enable_delayed_initialization` is automatically set in `braze.xml` when no compile-time API key is provided.
- Deprecates the configuration options `androidApiKey`, `iosApiKey`, and `baseUrl` that are used at compile time.
  - Instead, pass in the relevant credentials at runtime with `Braze.initialize(apiKey, endpoint)`.

##### Fixed
- Fixes `CFBundleShortVersionString` in Rich Push and Push Stories extension plists to use the correct Xcode build variable (`$(MARKETING_VERSION)`).

## 4.0.0

##### Breaking
- This version requires [`19.0.0`](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/19.0.0) of the Braze React Native SDK.
  - (Android) Fixed a memory leak in the data persistence layer.
  - (Android) Adds support for Braze.getInitialPushPayload() to handle push notification deep links when the app is launched from a terminated state. This resolves an issue where deep links from push notifications were not handled on Android when the app was cold started.

##### Fixed
- Fixes the `enableAutomaticGeofenceRequests` configuration on iOS to be assigned to the correct property.
  - Previously, this `app.json` configuration would be ignored and only enabled when `enableAutomaticLocationCollection` was `true`.

## 3.2.0

##### Added
- Updates the sample app to use [Expo SDK 54](https://expo.dev/changelog/sdk-54).
  - There are no known breaking incompatibilities with the Braze Expo plugin or Braze React Native SDK.
- Adds the `forwardUniversalLinks` option (default: `false`) to configure the native Swift SDK handling of universal links. See [`forwardUniversalLinks`](https://braze-inc.github.io/braze-swift-sdk/documentation/brazekit/braze/configuration-swift.class/forwarduniversallinks).
  - This value determines whether the SDK will automatically recognize and forward universal links to the system methods.

## 3.1.0

##### Added
- Adds the `iosUseUUIDAsDeviceId` option (default: `true`) to configure the native Swift SDK's device ID. See [`useUUIDAsDeviceId`](https://braze-inc.github.io/braze-swift-sdk/documentation/brazekit/braze/configuration-swift.class/useuuidasdeviceid).
  - This value determines whether the device ID will be assigned to a randomly generated UUID or, when set to `false`, the device's IDFV.
  - For more details, refer to [IDFV Collection](https://www.braze.com/docs/developer_guide/analytics/managing_data_collection#idfv-collection).

## 3.0.0

##### Breaking
- This version requires [`13.1.0`](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/13.1.0) of the Braze React Native SDK.
- Replaces the iOS `BrazeAppDelegate` method call of `BrazeReactUtils.populateInitialUrl` with `BrazeReactUtils.populateInitialPayload`.
  - This update resolves an issue where push opened events would not be triggered when clicking on a notification while the application is in a terminated state.
  - To fully leverage this update, replace all calls of `Braze.getInitialURL` with `Braze.getInitialPushPayload` in your JavaScript code.
    - The initial URL can now be accessed via the `url` property of the initial push payload.

##### Fixed
- Fixes the Expo prebuild script to prevent duplicate Braze properties from being added to `gradle.properties`.
  - Thanks for your contribution, @matinzd!

##### Added
- Updates the sample app to use [Expo SDK 51](https://expo.dev/changelog/2024/05-07-sdk-51).
  - There are no known breaking incompatibilities with the Braze Expo plugin or Braze React Native SDK.

## 2.1.2

##### Fixed
- Fixes the sample app to contain examples on configuring app extension build settings for Expo Application Services (EAS).

## 2.1.1

##### Fixed
- Tentative fix for code-signing notification extensions on iOS when using Expo Managed Workflow and Expo Application Services (EAS).

## 2.1.0

##### Added
- Adds support for Rich Push notifications and Push Stories.
  - Set `enableBrazeIosRichPush` to `true` in your `app.json` to enable Rich Push notifications.
  - Set `enableBrazeIosPushStories` to `true` and configure your app group name with `iosPushStoryAppGroup` in your `app.json` to enable Push Stories.
  - For further integration details, refer to the native Swift SDK instructions for [Rich Push Notifications](https://braze-inc.github.io/braze-swift-sdk/tutorials/braze/b2-rich-push-notifications) and [Push Stories](https://braze-inc.github.io/braze-swift-sdk/tutorials/braze/b3-push-stories).

## 2.0.0

##### Breaking
- Bumps the iOS minimum platform version to `13.4`, per the [Expo SDK 50 requirements](https://expo.dev/changelog/2024/01-18-sdk-50).
- This version requires version [8.3.0+](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/8.3.0) of the Braze React Native SDK to fully support Expo SDK 50.

##### Fixed
- Fixes Android compatibility with [Expo SDK 50](https://expo.dev/changelog/2024/01-18-sdk-50).
  - This release removes strict dependencies on Java 11 from the `build.gradle` file.
  - This fix adds namespacing and `buildFeatures.buildConfig` for compatibility with Android Gradle Plugin 8+.

## 1.2.0

##### Added
- Updates the `enableBrazeIosPush` configuration to use the [automatic push handling](https://braze-inc.github.io/braze-swift-sdk/tutorials/braze/b1-standard-push-notifications#Option-1-Automatic-push-notification-handling) features from the Braze Swift SDK.
  - This release requires version [8.2.0+](https://github.com/braze-inc/braze-react-native-sdk/releases/tag/8.2.0) of the Braze React Native SDK, this change allows the Braze Expo plugin to be compatible with incoming iOS notifications from Expo Notifications.
- Adds the `iosRequestPushPermissionsAutomatically` configuration to control whether iOS push permissions should be requested automatically on app launch.

## 1.1.2

##### Added
- Added Android support for the following configuration fields:
  - `androidPushNotificationHtmlRenderingEnabled, androidNotificationSmallIcon, androidNotificationLargeIcon, androidNotificationAccentColor`
- Added support for configuring a fallback Firebase Messaging Service on Android via `androidFirebaseMessagingFallbackServiceEnabled` and `androidFirebaseMessagingFallbackServiceClasspath`.
  - For example, if your fallback Firebase Messaging Service was `expo.modules.notifications.service.ExpoFirebaseMessagingService`, then your configuration would need to include:
  ```
    "androidFirebaseMessagingFallbackServiceEnabled": true,
    "androidFirebaseMessagingFallbackServiceClasspath": "expo.modules.notifications.service.ExpoFirebaseMessagingService",
  ```
  - You can find the proper fallback classpath in your Android merged `AndroidManifest.xml` file.
- Updated the sample app with version `6.0.1` of the the Braze React Native SDK.
  - This version demonstrates usage of the New Architecture and the Braze SDK as a Turbo Module.

## 1.1.1

##### Fixed
- Fixed an issue where `Braze.getInitialUrl()` could incorrectly return `null`.

## 1.1.0

##### ⚠ Breaking
- Now requires Braze React Native SDK v2.1.0+.
- Updates the default Kotlin version to 1.8.10 for Expo 48 compatibility. This value is overridden by the [`android.kotlinVersion`](https://docs.expo.dev/versions/latest/sdk/build-properties/#pluginconfigtypeandroid) property in `app.json`.

##### Changed
- No longer requires static linkage of frameworks for iOS.

## 1.0.1

##### Fixed
- Fixed an issue introduced in 1.0.0 where setting `enableAutoLocationCollection` to any value in `app.json` would enable the option on iOS.

## 1.0.0

##### ⚠ Breaking
- Adds support for Braze React Native SDK v2.0.2+. This version is not backwards compatible with previous versions of Braze React Native SDK.

## 0.6.0

##### ⚠ Breaking
- The Braze Expo Plugin now requires Expo 47.
- `google-services.json` is no longer required to be placed in the `assets` folder. The filepath is now set in `app.json` through the [`googleServicesFile`](https://docs.expo.dev/versions/latest/config/app/#googleservicesfile-1) property.

##### Added
- Added a new configuration prop `androidHandlePushDeepLinksAutomatically` that allows the Braze SDK to automatically handle push deep links on Android.

## 0.5.0

##### ⚠ Breaking
- The iOS deployment target has been changed to 13.0 for compatibility with Expo 47.

## 0.4.0

##### ⚠ Breaking
- Renamed the prop `fcmSenderID` to `firebaseCloudMessagingSenderId`.

##### Added
- Added support for Android and iOS push.

## 0.3.1

##### Fixed
- Fixed an issue where the `minimumTriggerIntervalInSeconds` prop did not work as expected on Android.

## 0.3.0

##### ⚠ Breaking
- Renamed `customEndpoint` to `baseUrl`.

## 0.2.0

##### ⚠ Breaking
- Removed the `apiKey` prop and replaced it with `iosApiKey` and `androidApiKey` parameters, both of which are required.

## 0.1.0

- Initial release with support for in-app messages, content cards, and analytics.
