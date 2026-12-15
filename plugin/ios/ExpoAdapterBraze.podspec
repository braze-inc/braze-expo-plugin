require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

# React Native 0.87 and later builds pods that use Swift packages into the shared products directory,
# which moves the module map of the Braze React Native SDK pod out of its own subdirectory. React Native
# does not update the path in the configuration of pods that depend on it, such as this one.
module ExpoAdapterBrazeSPM
  module SPMManager
    private

    def rewrite_aggregate_modulemap_references(installer, pod_names)
      super

      braze = installer.pod_targets.find { |pod| pod.pod_name == 'braze-react-native-sdk' }
      return unless braze && pod_names.include?(braze.pod_name)

      old_path = "${PODS_CONFIGURATION_BUILD_DIR}/#{braze.label}/#{braze.product_module_name}.modulemap"
      new_path = "${PODS_CONFIGURATION_BUILD_DIR}/#{braze.product_module_name}.modulemap"
      Dir.glob(File.join(installer.sandbox.target_support_files_dir('ExpoAdapterBraze'), '*.xcconfig')).each do |path|
        contents = File.read(path)
        File.write(path, contents.gsub(old_path, new_path)) if contents.include?(old_path)
      end
    end
  end
end

if defined?(::SPMManager) &&
   ::SPMManager.private_method_defined?(:rewrite_aggregate_modulemap_references) &&
   !::SPMManager.ancestors.include?(ExpoAdapterBrazeSPM::SPMManager)
  ::SPMManager.prepend(ExpoAdapterBrazeSPM::SPMManager)
end

Pod::Spec.new do |s|
  s.name           = 'ExpoAdapterBraze'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = package['license']
  s.author         = package['author']
  s.homepage       = package['homepage']
  s.platform       = :ios, '13.4'
  s.swift_version  = '5.4'
  s.source         = { git: 'https://github.com/expo/config-plugins.git' }
  s.static_framework = true

  s.dependency 'Expo'
  s.dependency 'ExpoModulesCore'
  s.dependency 'React-Core'
  s.dependency 'braze-react-native-sdk', '>= 25.0.0'

  # The Braze Swift SDK is built by Swift Package Manager for the Braze React Native SDK pod, into the shared
  # products directory. This pod imports it directly, so it needs that directory on its search paths.
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'FRAMEWORK_SEARCH_PATHS' => '$(inherited) "${PODS_CONFIGURATION_BUILD_DIR}"',
    'SWIFT_INCLUDE_PATHS' => '$(inherited) "${PODS_CONFIGURATION_BUILD_DIR}"'
  }

  if !$ExpoUseSources&.include?(package['name']) && ENV['EXPO_USE_SOURCE'].to_i == 0 && File.exist?("#{s.name}.xcframework") && Gem::Version.new(Pod::VERSION) >= Gem::Version.new('1.10.0')
    s.source_files = "#{s.name}/**/*.h"
    s.vendored_frameworks = "#{s.name}.xcframework"
  else
    s.source_files = "#{s.name}/**/*.{h,m,swift}"
  end
end
