// swift-tools-version: 6.0
import PackageDescription

// Expo builds this manifest as it stands because it depends on ExpoModulesCoreHeaders. The local
// package paths are relative to build/generated/autolinking/expo/direct/@braze/expo-plugin in the app.
// Keep the Braze Swift SDK version in step with the Braze React Native SDK.
let package = Package(
  name: "braze-expo-plugin",
  platforms: [.iOS("16.4")],
  products: [
    .library(name: "ExpoAdapterBraze", targets: ["ExpoAdapterBraze"])
  ],
  dependencies: [
    .package(url: "https://github.com/braze-inc/braze-swift-sdk", .upToNextMinor(from: "20.0.0")),
    .package(name: "ExpoModulesCoreHeaders", path: "../../ExpoModulesCoreHeaders"),
    .package(name: "expo", path: "../../../expo-source/expo"),
    .package(name: "braze_react_native_sdk", path: "../../../../libs/braze_react_native_sdk"),
  ],
  targets: [
    .target(
      name: "ExpoAdapterBraze",
      dependencies: [
        .product(name: "BrazeKit", package: "braze-swift-sdk"),
        .product(name: "BrazeUI", package: "braze-swift-sdk"),
        .product(name: "BrazeLocation", package: "braze-swift-sdk"),
        .product(name: "ExpoModulesCoreHeaders", package: "ExpoModulesCoreHeaders"),
        .product(name: "Expo", package: "expo"),
        .product(name: "braze_react_native_sdk", package: "braze_react_native_sdk"),
      ],
      path: "ios/ExpoAdapterBraze",
      exclude: ["RichPush", "PushStories"],
      sources: ["BrazeAppDelegate.swift", "BrazeAppSceneDelegate.swift"],
      swiftSettings: [.swiftLanguageMode(.v5)]
    )
  ]
)
