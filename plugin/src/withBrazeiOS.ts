import { ConfigPlugin, withInfoPlist, withXcodeProject, withDangerousMod, withEntitlementsPlist } from "expo/config-plugins";

import { ConfigProps } from "./types";
import { withBrazeScene } from "./withBrazeScene";

const fs = require('fs');
const path = require('path');

const BRAZE_IOS_RICH_PUSH_TARGET = 'BrazeExpoRichPush';
const BRAZE_IOS_PUSH_STORY_TARGET = 'BrazeExpoPushStories';

const BRAZE_IOS_RICH_PUSH_FILES = [
  'NotificationService.swift',
  `${BRAZE_IOS_RICH_PUSH_TARGET}-Info.plist`,
  `${BRAZE_IOS_RICH_PUSH_TARGET}.entitlements`
];
const BRAZE_IOS_PUSH_STORY_FILES = [
  'NotificationViewController.swift',
  `${BRAZE_IOS_PUSH_STORY_TARGET}-Info.plist`,
  `${BRAZE_IOS_PUSH_STORY_TARGET}.entitlements`
];

// Swift package products linked into the extension targets.
const BRAZE_IOS_NOTIFICATION_SERVICE_PRODUCT = 'BrazeNotificationService';
const BRAZE_IOS_PUSH_STORY_PRODUCT = 'BrazePushStory';

const BRAZE_SWIFT_SDK_PACKAGE_NAME = 'braze-swift-sdk';
const BRAZE_SWIFT_SDK_REPOSITORY_URL = 'https://github.com/braze-inc/braze-swift-sdk';

/**
 * Reads the Braze Swift SDK version that `@braze/react-native-sdk` pins in its `Package.swift`.
 *
 * The extensions must resolve the same minor version as the app, which gets the Braze Swift SDK
 * through Swift Package Manager from the `braze-react-native-sdk` pod.
 */
export function getBrazeSwiftSdkVersion(projectRoot: string): string {
  const packageSwiftPath = require.resolve('@braze/react-native-sdk/Package.swift', { paths: [projectRoot] });
  const packageSwift = fs.readFileSync(packageSwiftPath, 'utf8');
  const version = packageSwift.match(/let brazeSwiftSDKVersion = "([^"]+)"/)?.[1];
  if (!version) {
    throw new Error(`[@braze/expo-plugin] Could not read the Braze Swift SDK version from ${packageSwiftPath}.`);
  }
  return version;
}

/**
 * Links a product of the Braze Swift SDK package into an extension target, unless it is already linked.
 *
 * The `xcode` package has no Swift Package Manager helpers, so the objects are written the way Xcode
 * writes them: one `XCRemoteSwiftPackageReference` on the project (shared by both extensions), an
 * `XCSwiftPackageProductDependency` on the target and a `PBXBuildFile` in its Frameworks phase.
 *
 * Also runs on an extension target created by an earlier version of this plugin, which linked the
 * product through CocoaPods instead.
 */
export function addBrazeSwiftPackageProduct(
  project: any,
  targetName: string,
  productName: string,
  version: string,
) {
  const targetUuid = project.findTargetKey(`"${targetName}"`) ?? project.findTargetKey(targetName);
  if (!targetUuid) {
    return;
  }
  const target = project.pbxNativeTargetSection()[targetUuid];
  target.packageProductDependencies = target.packageProductDependencies || [];
  if (target.packageProductDependencies.some((dependency: { comment?: string }) => dependency.comment === productName)) {
    return;
  }

  const objects = project.hash.project.objects;
  objects['XCRemoteSwiftPackageReference'] = objects['XCRemoteSwiftPackageReference'] || {};
  objects['XCSwiftPackageProductDependency'] = objects['XCSwiftPackageProductDependency'] || {};

  const packageComment = `XCRemoteSwiftPackageReference "${BRAZE_SWIFT_SDK_PACKAGE_NAME}"`;
  const packageReferences = objects['XCRemoteSwiftPackageReference'];
  let packageUuid = Object.keys(packageReferences).find((uuid) =>
    !uuid.endsWith('_comment')
      && packageReferences[uuid].repositoryURL === `"${BRAZE_SWIFT_SDK_REPOSITORY_URL}"`
  );
  if (!packageUuid) {
    packageUuid = project.generateUuid() as string;
    packageReferences[packageUuid] = {
      isa: 'XCRemoteSwiftPackageReference',
      repositoryURL: `"${BRAZE_SWIFT_SDK_REPOSITORY_URL}"`,
      requirement: {
        kind: 'upToNextMinorVersion',
        minimumVersion: version,
      },
    };
    packageReferences[`${packageUuid}_comment`] = packageComment;

    const pbxProject = project.getFirstProject().firstProject;
    pbxProject.packageReferences = pbxProject.packageReferences || [];
    pbxProject.packageReferences.push({ value: packageUuid, comment: packageComment });
  }

  const productUuid = project.generateUuid();
  objects['XCSwiftPackageProductDependency'][productUuid] = {
    isa: 'XCSwiftPackageProductDependency',
    package: packageUuid,
    package_comment: packageComment,
    productName,
  };
  objects['XCSwiftPackageProductDependency'][`${productUuid}_comment`] = productName;

  target.packageProductDependencies.push({ value: productUuid, comment: productName });

  const buildFileUuid = project.generateUuid();
  const buildFileComment = `${productName} in Frameworks`;
  objects['PBXBuildFile'][buildFileUuid] = {
    isa: 'PBXBuildFile',
    productRef: productUuid,
    productRef_comment: productName,
  };
  objects['PBXBuildFile'][`${buildFileUuid}_comment`] = buildFileComment;
  const frameworksBuildPhase = project.pbxFrameworksBuildPhaseObj(targetUuid);
  frameworksBuildPhase.files.push({ value: buildFileUuid, comment: buildFileComment });
}

/**
 * Removes the extension target that earlier versions of this plugin appended to the Podfile, which
 * linked the extension against the CocoaPods release of the Braze Swift SDK.
 */
export function removeLegacyExtensionPodTarget(podfile: string, targetName: string): string {
  const legacyTarget = new RegExp(`\\n[ \\t]*target '${targetName}' do\\n[\\s\\S]*?\\n[ \\t]*end\\n[ \\t]*`);
  return podfile.replace(legacyTarget, '\n');
}

/**
 * True when any Braze iOS push integration is enabled. Used to add the
 * `aps-environment` entitlement so APNs registration works.
 */
export function shouldAddIosPushEntitlement(props: ConfigProps): boolean {
  return (
    props.enableBrazeIosPush === true ||
    props.enableBrazeIosRichPush === true ||
    props.enableBrazeIosPushStories === true
  );
}

export const withBrazeInfoPlist: ConfigPlugin<ConfigProps> = (config, props) => {
  return withInfoPlist(config, (config) => {
    delete config.modResults.Braze;
    const { iosApiKey, baseUrl } = props;

    // Always create the Braze plist dictionary so non-credential settings (push,
    // geofence, etc.) are available to BrazeAppDelegate for both the legacy and
    // delayed initialization paths.
    config.modResults.Braze = {};

    if (iosApiKey) {
      config.modResults.Braze.ApiKey = iosApiKey;
    }
    if (baseUrl) {
      config.modResults.Braze.Endpoint = baseUrl;
    }

    if (props.sessionTimeout != null) {
      config.modResults.Braze.SessionTimeout = props.sessionTimeout;
    }

    if (props.enableSdkAuthentication != null) {
      config.modResults.Braze.EnableSDKAuth = props.enableSdkAuthentication;
    }

    if (props.logLevel != null) {
      config.modResults.Braze.LogLevel = props.logLevel;
    }

    if (props.enableGeofence != null) {
      config.modResults.Braze.EnableGeofence = props.enableGeofence;
    }

    if (props.minimumTriggerIntervalInSeconds != null) {
      config.modResults.Braze.TriggerInterval = props.minimumTriggerIntervalInSeconds;
    }

    if (props.enableAutomaticLocationCollection != null) {
      config.modResults.Braze.EnableAutomaticLocationCollection = props.enableAutomaticLocationCollection;
    }

    if (props.enableAutomaticGeofenceRequests != null) {
      config.modResults.Braze.EnableAutomaticGeofenceRequests = props.enableAutomaticGeofenceRequests;
    }

    if (props.dismissModalOnOutsideTap != null) {
      config.modResults.Braze.DismissModalOnOutsideTap = props.dismissModalOnOutsideTap;
    }

    if (props.enableBrazeIosPush != null) {
      config.modResults.Braze.UseBrazePush = props.enableBrazeIosPush;
    }

    if (props.iosRequestPushPermissionsAutomatically != null) {
      config.modResults.Braze.RequestPushPermissionsAutomatically = props.iosRequestPushPermissionsAutomatically;
    }

    if (props.iosPushStoryAppGroup != null) {
      config.modResults.Braze.BrazePushStoryAppGroup = props.iosPushStoryAppGroup;
    }

    if (props.iosForwardUniversalLinks != null) {
      config.modResults.Braze.ForwardUniversalLinks = props.iosForwardUniversalLinks;
    }

    return config;
  });
}

export const withBrazeEntitlements: ConfigPlugin<ConfigProps> = (config, props) => {
  return withEntitlementsPlist(config, (config) => {
    // Add the app group to the main application target's entitlements.
    if (props.enableBrazeIosPushStories === true && props.iosPushStoryAppGroup != null) {
      const appGroupsKey = 'com.apple.security.application-groups';
      const existingAppGroups = config.modResults[appGroupsKey];
      if (Array.isArray(existingAppGroups) && !existingAppGroups.includes(props.iosPushStoryAppGroup)) {
        config.modResults[appGroupsKey] = existingAppGroups.concat([props.iosPushStoryAppGroup]);
      } else {
        config.modResults[appGroupsKey] = [props.iosPushStoryAppGroup];
      }
    }
    // Main app APNs entitlement (same behavior as expo-notifications: default
    // `development` in the generated plist; set `iosPushEntitlementsMode` for
    // `production` when required). Never overwrite an existing `aps-environment`.
    if (shouldAddIosPushEntitlement(props) && !config.modResults['aps-environment']) {
      config.modResults['aps-environment'] = props.iosPushEntitlementsMode ?? 'development';
    }
    return config;
  });
};

// Modify the Xcode project to include the Notification Service Extension and its relevant files.
export const withBrazeXcodeProject: ConfigPlugin<ConfigProps> = (config, props) => {
  return withXcodeProject(config, (config) => {

    if (props.enableBrazeIosRichPush === true || props.enableBrazeIosPushStories === true) {
      // Initialize with an empty object if these top-level objects are non-existent.
      // This guarantees that the extension targets will have a destination.
      const objects = config.modResults.hash.project.objects;
      objects['PBXTargetDependency'] = objects['PBXTargetDependency'] || {};
      objects['PBXContainerItemProxy'] = objects['PBXContainerItemProxy'] || {};

      const groups = objects['PBXGroup'];
      const xcconfigs = objects['XCBuildConfiguration'];
      const brazeSwiftSdkVersion = getBrazeSwiftSdkVersion(config.modRequest.projectRoot);

      // Retrieve Swift version and code signing settings from main target to apply to dependency targets.
      let swiftVersion;
      let codeSignStyle;
      let codeSignIdentity;
      let otherCodeSigningFlags;
      let developmentTeam;
      let provisioningProfile;
      for (const configUUID of Object.keys(xcconfigs)) {
        const buildSettings = xcconfigs[configUUID].buildSettings;
        if (!swiftVersion && buildSettings && buildSettings.SWIFT_VERSION) {
          swiftVersion = buildSettings.SWIFT_VERSION;
          codeSignStyle = buildSettings.CODE_SIGN_STYLE;
          codeSignIdentity = buildSettings.CODE_SIGN_IDENTITY;
          otherCodeSigningFlags = buildSettings.OTHER_CODE_SIGN_FLAGS;
          developmentTeam = buildSettings.DEVELOPMENT_TEAM;
          provisioningProfile = buildSettings.PROVISIONING_PROFILE_SPECIFIER;
          break;
        }
      }

      // Rich Push Notification Service Extension
      if (props.enableBrazeIosRichPush === true && !config.modResults.pbxGroupByName(BRAZE_IOS_RICH_PUSH_TARGET)) {
        // Add the Notification Service Extension target.
        const richPushTarget = config.modResults.addTarget(
          BRAZE_IOS_RICH_PUSH_TARGET,
          'app_extension',
          BRAZE_IOS_RICH_PUSH_TARGET,
          `${config.ios?.bundleIdentifier}.${BRAZE_IOS_RICH_PUSH_TARGET}`,
        );

        // Add the relevant files to the PBX group.
        const brazeNotificationServiceGroup = config.modResults.addPbxGroup(
          BRAZE_IOS_RICH_PUSH_FILES,
          BRAZE_IOS_RICH_PUSH_TARGET,
          BRAZE_IOS_RICH_PUSH_TARGET,
        );

        for (const groupUUID of Object.keys(groups)) {
          if (typeof groups[groupUUID] === 'object'
                && groups[groupUUID].name === undefined
                && groups[groupUUID].path === undefined) {
            config.modResults.addToPbxGroup(brazeNotificationServiceGroup.uuid, groupUUID);
          }
        };

        for (const configUUID of Object.keys(xcconfigs)) {
          const buildSettings = xcconfigs[configUUID].buildSettings;
          if (buildSettings && buildSettings.PRODUCT_NAME === `"${BRAZE_IOS_RICH_PUSH_TARGET}"`) {
            buildSettings.SWIFT_VERSION = swiftVersion;
            buildSettings.CODE_SIGN_ENTITLEMENTS = `${BRAZE_IOS_RICH_PUSH_TARGET}/${BRAZE_IOS_RICH_PUSH_TARGET}.entitlements`;
            if (codeSignStyle) { buildSettings.CODE_SIGN_STYLE = codeSignStyle; }
            if (codeSignIdentity) { buildSettings.CODE_SIGN_IDENTITY = codeSignIdentity; }
            if (otherCodeSigningFlags) { buildSettings.OTHER_CODE_SIGN_FLAGS = otherCodeSigningFlags; }
            if (developmentTeam) { buildSettings.DEVELOPMENT_TEAM = developmentTeam; }
            if (provisioningProfile) { buildSettings.PROVISIONING_PROFILE_SPECIFIER = provisioningProfile; }
          }
        }

        // Set up target build phase scripts.
        config.modResults.addBuildPhase(
          [
            'NotificationService.swift',
          ],
          'PBXSourcesBuildPhase',
          'Sources',
          richPushTarget.uuid
        );

        config.modResults.addBuildPhase(
          ['UserNotifications.framework'],
          'PBXFrameworksBuildPhase',
          'Frameworks',
          richPushTarget.uuid
        );
      }

      // Push Stories Notification Content Extension
      if (props.enableBrazeIosPushStories === true
            && props.iosPushStoryAppGroup != null
            && !config.modResults.pbxGroupByName(BRAZE_IOS_PUSH_STORY_TARGET)) {
        // Add the Notification Content Extension target.
        const pushStoriesTarget = config.modResults.addTarget(
          BRAZE_IOS_PUSH_STORY_TARGET,
          'app_extension',
          BRAZE_IOS_PUSH_STORY_TARGET,
          `${config.ios?.bundleIdentifier}.${BRAZE_IOS_PUSH_STORY_TARGET}`,
        );

        // Add the relevant files to the PBX group.
        const brazeNotificationServiceGroup = config.modResults.addPbxGroup(
          BRAZE_IOS_PUSH_STORY_FILES,
          BRAZE_IOS_PUSH_STORY_TARGET,
          BRAZE_IOS_PUSH_STORY_TARGET,
        );

        for (const groupUUID of Object.keys(groups)) {
          if (typeof groups[groupUUID] === 'object'
                && groups[groupUUID].name === undefined
                && groups[groupUUID].path === undefined) {
            config.modResults.addToPbxGroup(brazeNotificationServiceGroup.uuid, groupUUID);
          }
        };

        for (const configUUID of Object.keys(xcconfigs)) {
          const buildSettings = xcconfigs[configUUID].buildSettings;
          if (buildSettings && buildSettings.PRODUCT_NAME === `"${BRAZE_IOS_PUSH_STORY_TARGET}"`) {
            buildSettings.BRAZE_PUSH_STORY_APP_GROUP = props.iosPushStoryAppGroup;
            buildSettings.SWIFT_VERSION = swiftVersion;
            buildSettings.CODE_SIGN_ENTITLEMENTS = `${BRAZE_IOS_PUSH_STORY_TARGET}/${BRAZE_IOS_PUSH_STORY_TARGET}.entitlements`;
            if (codeSignStyle) { buildSettings.CODE_SIGN_STYLE = codeSignStyle; }
            if (codeSignIdentity) { buildSettings.CODE_SIGN_IDENTITY = codeSignIdentity; }
            if (otherCodeSigningFlags) { buildSettings.OTHER_CODE_SIGN_FLAGS = otherCodeSigningFlags; }
            if (developmentTeam) { buildSettings.DEVELOPMENT_TEAM = developmentTeam; }
            if (provisioningProfile) { buildSettings.PROVISIONING_PROFILE_SPECIFIER = provisioningProfile; }
          }
        }

        // Set up target build phase scripts.
        config.modResults.addBuildPhase(
          [
            'NotificationViewController.swift',
          ],
          'PBXSourcesBuildPhase',
          'Sources',
          pushStoriesTarget.uuid
        );

        config.modResults.addBuildPhase(
          [
            'UserNotifications.framework',
            'UserNotificationsUI.framework'
          ],
          'PBXFrameworksBuildPhase',
          'Frameworks',
          pushStoriesTarget.uuid
        );
      }

      if (props.enableBrazeIosRichPush === true) {
        addBrazeSwiftPackageProduct(
          config.modResults,
          BRAZE_IOS_RICH_PUSH_TARGET,
          BRAZE_IOS_NOTIFICATION_SERVICE_PRODUCT,
          brazeSwiftSdkVersion,
        );
      }

      if (props.enableBrazeIosPushStories === true && props.iosPushStoryAppGroup != null) {
        addBrazeSwiftPackageProduct(
          config.modResults,
          BRAZE_IOS_PUSH_STORY_TARGET,
          BRAZE_IOS_PUSH_STORY_PRODUCT,
          brazeSwiftSdkVersion,
        );
      }
    }

    return config;
  });
};

function removeLegacyPodTarget(projectRoot: string, targetName: string) {
  const podfilePath = `${projectRoot}/ios/Podfile`;
  if (!fs.existsSync(podfilePath)) {
    return;
  }
  const podfile = fs.readFileSync(podfilePath, 'utf8');
  const updatedPodfile = removeLegacyExtensionPodTarget(podfile, targetName);
  if (updatedPodfile !== podfile) {
    fs.writeFileSync(podfilePath, updatedPodfile);
  }
}

// Direct modifications to the project files.
// Used for any operations that can't be contained within direct manipulation of the Xcode project or properties.
export const withBrazeDangerousMod: ConfigPlugin<ConfigProps> = (config, props) => {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const projectRoot = config.modRequest.projectRoot;

      if (props.enableBrazeIosRichPush === true) {
        // Copy Rich Push files to project path.
        const absoluteSource = require.resolve('@braze/expo-plugin/ios/ExpoAdapterBraze/RichPush/NotificationService.swift');
        const sourcePath = path.dirname(absoluteSource);
        const destinationPath = `${projectRoot}/ios/${BRAZE_IOS_RICH_PUSH_TARGET}`;
        if (!fs.existsSync(`${destinationPath}`)) {
          fs.mkdirSync(`${destinationPath}`);
        }
        for (const file of BRAZE_IOS_RICH_PUSH_FILES) {
          fs.copyFileSync(`${sourcePath}/${file}`, `${destinationPath}/${file}`);
        }

        // The extension gets `BrazeNotificationService` through Swift Package Manager (see
        // `withBrazeXcodeProject`): drop the Podfile target that earlier versions added.
        removeLegacyPodTarget(projectRoot, BRAZE_IOS_RICH_PUSH_TARGET);
      }

      if (props.enableBrazeIosPushStories === true) {
        // Copy Push Stories files to project path.
        const absoluteSource = require.resolve('@braze/expo-plugin/ios/ExpoAdapterBraze/PushStories/NotificationViewController.swift');
        const sourcePath = path.dirname(absoluteSource);
        const destinationPath = `${projectRoot}/ios/${BRAZE_IOS_PUSH_STORY_TARGET}`;
        if (!fs.existsSync(`${destinationPath}`)) {
          fs.mkdirSync(`${destinationPath}`);
        }
        for (const file of BRAZE_IOS_PUSH_STORY_FILES) {
          fs.copyFileSync(`${sourcePath}/${file}`, `${destinationPath}/${file}`);
        }

        // The extension gets `BrazePushStory` through Swift Package Manager (see
        // `withBrazeXcodeProject`): drop the Podfile target that earlier versions added.
        removeLegacyPodTarget(projectRoot, BRAZE_IOS_PUSH_STORY_TARGET);
      }

      return config;
    },
  ]);
};

export const withIOSBrazeSdk: ConfigPlugin<ConfigProps> = (config, props) => {
  config = withBrazeInfoPlist(config, props);
  config = withBrazeEntitlements(config, props);
  config = withBrazeXcodeProject(config, props);
  config = withBrazeDangerousMod(config, props);
  config = withBrazeScene(config);
  return config;
};
