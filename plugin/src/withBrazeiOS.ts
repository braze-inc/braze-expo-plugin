import { createRequire } from "module";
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

const BRAZE_SWIFT_SDK_URL = 'https://github.com/braze-inc/braze-swift-sdk';
const BRAZE_SWIFT_SDK_PACKAGE_NAME = 'braze-swift-sdk';
const BRAZE_IOS_NOTIFICATION_SERVICE_PRODUCT = 'BrazeNotificationService';
const BRAZE_IOS_PUSH_STORY_PRODUCT = 'BrazePushStory';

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

/**
 * Reads the Braze Swift SDK version that the installed Braze React Native SDK pins in its Package.swift,
 * so the extension targets resolve the same minor version as the app.
 */
export function getBrazeSwiftSdkVersion(projectRoot: string | undefined): string {
  const projectRequire = createRequire(path.join(projectRoot ?? process.cwd(), 'package.json'));
  const packageSwiftPath = projectRequire.resolve('@braze/react-native-sdk/Package.swift');
  const packageSwift = fs.readFileSync(packageSwiftPath, 'utf8');
  const version = /let brazeSwiftSDKVersion = "([^"]+)"/.exec(packageSwift)?.[1];
  if (!version) {
    throw new Error(`[@braze/expo-plugin] Could not read the Braze Swift SDK version from ${packageSwiftPath}.`);
  }
  return version;
}

/** Returns the named top-level section of the Xcode project objects, creating it when the project has none. */
function getProjectSection(project: any, sectionName: string): Record<string, any> {
  const objects = project.hash.project.objects;
  objects[sectionName] = objects[sectionName] || {};
  return objects[sectionName];
}

/**
 * Returns the project's reference to the Braze Swift package, creating it when the project has none, and
 * sets its version requirement. Both extension targets share the one reference.
 */
function ensureBrazeSwiftPackageReference(project: any, version: string): { uuid: string; comment: string } {
  const references = getProjectSection(project, 'XCRemoteSwiftPackageReference');
  const comment = `XCRemoteSwiftPackageReference "${BRAZE_SWIFT_SDK_PACKAGE_NAME}"`;
  const requirement = { kind: 'upToNextMinorVersion', minimumVersion: version };

  const existingUuid = Object.keys(references).find(
    (uuid) => !uuid.endsWith('_comment') && references[uuid].repositoryURL === `"${BRAZE_SWIFT_SDK_URL}"`,
  );
  if (existingUuid) {
    references[existingUuid].requirement = requirement;
    return { uuid: existingUuid, comment };
  }

  const uuid = project.generateUuid() as string;
  references[uuid] = {
    isa: 'XCRemoteSwiftPackageReference',
    repositoryURL: `"${BRAZE_SWIFT_SDK_URL}"`,
    requirement,
  };
  references[`${uuid}_comment`] = comment;

  const pbxProject = project.getFirstProject().firstProject;
  pbxProject.packageReferences = pbxProject.packageReferences || [];
  pbxProject.packageReferences.push({ value: uuid, comment });
  return { uuid, comment };
}

/**
 * Links a product of the Braze Swift package into an extension target, unless it is already linked.
 * The xcode library has no helper for Swift packages, so the project objects are written the way
 * Xcode writes them: a product dependency on the target and a build file in its Frameworks phase.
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

  // This runs even when the product is already linked, so that upgrading the Braze React Native SDK
  // without a clean prebuild updates the version requirement.
  const packageReference = ensureBrazeSwiftPackageReference(project, version);

  const isLinked = target.packageProductDependencies.some(
    (dependency: { comment?: string }) => dependency.comment === productName,
  );
  if (isLinked) {
    return;
  }

  const productDependencies = getProjectSection(project, 'XCSwiftPackageProductDependency');
  const productUuid = project.generateUuid() as string;
  productDependencies[productUuid] = {
    isa: 'XCSwiftPackageProductDependency',
    package: packageReference.uuid,
    package_comment: packageReference.comment,
    productName,
  };
  productDependencies[`${productUuid}_comment`] = productName;
  target.packageProductDependencies.push({ value: productUuid, comment: productName });

  const buildFiles = getProjectSection(project, 'PBXBuildFile');
  const buildFileUuid = project.generateUuid() as string;
  const buildFileComment = `${productName} in Frameworks`;
  buildFiles[buildFileUuid] = {
    isa: 'PBXBuildFile',
    productRef: productUuid,
    productRef_comment: productName,
  };
  buildFiles[`${buildFileUuid}_comment`] = buildFileComment;
  project.pbxFrameworksBuildPhaseObj(targetUuid).files.push({ value: buildFileUuid, comment: buildFileComment });
}

/**
 * Removes the extension target that earlier versions of this plugin appended to the Podfile. It linked
 * the extension against the CocoaPods release of the Braze Swift SDK, which is no longer published.
 */
export function removeLegacyExtensionPodTarget(podfile: string, targetName: string): string {
  const legacyTarget = new RegExp(`\\n[ \\t]*target '${targetName}' do\\n[\\s\\S]*?\\n[ \\t]*end\\n[ \\t]*`);
  return podfile.replace(legacyTarget, '\n');
}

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
    // Push stories also needs an app group to share data with the main app.
    const richPushEnabled = props.enableBrazeIosRichPush === true;
    const pushStoriesEnabled = props.enableBrazeIosPushStories === true && props.iosPushStoryAppGroup != null;

    if (richPushEnabled || pushStoriesEnabled) {
      const brazeSwiftSdkVersion = getBrazeSwiftSdkVersion(config.modRequest?.projectRoot);

      // Initialize with an empty object if these top-level objects are non-existent.
      // This guarantees that the extension targets will have a destination.
      const objects = config.modResults.hash.project.objects;
      objects['PBXTargetDependency'] = objects['PBXTargetDependency'] || {};
      objects['PBXContainerItemProxy'] = objects['PBXContainerItemProxy'] || {};

      const groups = objects['PBXGroup'];
      const xcconfigs = objects['XCBuildConfiguration'];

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
      if (richPushEnabled && !config.modResults.pbxGroupByName(BRAZE_IOS_RICH_PUSH_TARGET)) {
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
      if (pushStoriesEnabled && !config.modResults.pbxGroupByName(BRAZE_IOS_PUSH_STORY_TARGET)) {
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

      if (richPushEnabled) {
        addBrazeSwiftPackageProduct(
          config.modResults,
          BRAZE_IOS_RICH_PUSH_TARGET,
          BRAZE_IOS_NOTIFICATION_SERVICE_PRODUCT,
          brazeSwiftSdkVersion,
        );
      }

      if (pushStoriesEnabled) {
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

// Direct modifications to the project files.
// Used for any operations that can't be contained within direct manipulation of the Xcode project or properties.
export const withBrazeDangerousMod: ConfigPlugin<ConfigProps> = (config, props) => {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const projectRoot = config.modRequest.projectRoot;

      // Copy the rich push extension files.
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
        removeLegacyPodTarget(projectRoot, BRAZE_IOS_RICH_PUSH_TARGET);
      }

      // Copy the push stories extension files.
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
