# CozyMoney : installe dans le projet Xcode l'essai de la commande Siri (mobile/natif/ios/EssaiSiri), avec son schéma « EssaiSiri ».
# Usage (depuis mobile/, après « npm run siri-ios ») :  ruby scripts/essai-siri-ios.rb     Peut être relancé sans risque.
require "fileutils"
require "xcodeproj"

NOM    = "EssaiSiri"
RACINE = File.expand_path("../ios/App", __dir__)
PROJET = File.join(RACINE, "App.xcodeproj")
abort "ios/App/App.xcodeproj introuvable : lancez d'abord « npm run preparer-ios »." unless File.exist?(PROJET)
projet = Xcodeproj::Project.open(PROJET)
app = projet.targets.find { |t| t.name == "App" } or abort "Cible « App » introuvable dans le projet."

FileUtils.mkdir_p(File.join(RACINE, NOM))
FileUtils.cp(File.expand_path("../natif/ios/#{NOM}/#{NOM}UITests.swift", __dir__), File.join(RACINE, NOM))
cible = projet.targets.find { |t| t.name == NOM }
unless cible
  cible = projet.new_target(:ui_test_bundle, NOM, :ios, "16.0")
  cible.add_file_references([projet.main_group.new_group(NOM, NOM).new_reference("#{NOM}UITests.swift")])
  cible.add_dependency(app)
  cible.build_configurations.each do |c|
    c.build_settings.merge!("TEST_TARGET_NAME" => "App", "PRODUCT_NAME" => "$(TARGET_NAME)", "PRODUCT_BUNDLE_IDENTIFIER" => "io.github.simojelloun.floussi.essaisiri",
      "GENERATE_INFOPLIST_FILE" => "YES", "SWIFT_VERSION" => "5.0", "CODE_SIGN_STYLE" => "Automatic", "TARGETED_DEVICE_FAMILY" => "1,2", "IPHONEOS_DEPLOYMENT_TARGET" => "16.0",
      "CURRENT_PROJECT_VERSION" => "1", "MARKETING_VERSION" => "1.0", "LD_RUNPATH_SEARCH_PATHS" => ["$(inherited)", "@executable_path/Frameworks", "@loader_path/Frameworks"])
  end
  projet.save
end
schema = Xcodeproj::XCScheme.new
schema.add_build_target(app)
schema.add_test_target(cible)
schema.set_launch_target(app)
schema.save_as(PROJET, NOM, true)
puts "iOS : essai « #{NOM} » prêt."
