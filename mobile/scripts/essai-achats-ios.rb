# CozyMoney : installe dans le projet Xcode l'essai des achats Premium avec le magasin d'essai de Xcode
# (aucun compte Apple, aucun produit dans App Store Connect, rien de réel n'est acheté). Voir NOTICE.md, section 7 quater.
# Usage (depuis mobile/, après « npm run preparer-ios ») :  gem install --user-install xcodeproj   puis   npm run essai-achats-ios
# Le script peut être relancé sans risque. Il ajoute :
#   - la cible de test « EssaiAchats » (le test qui pilote l'appli) et le magasin d'essai CozyMoney.storekit ;
#   - un schéma « EssaiAchats », à part : le schéma « App », celui des vraies versions, n'est pas touché.
require "fileutils"
require "json"
require "securerandom"
require "xcodeproj"

NOM    = "EssaiAchats"
RACINE = File.expand_path("../ios/App", __dir__)
PROJET = File.join(RACINE, "App.xcodeproj")
SOURCE = File.expand_path("../natif/ios/#{NOM}", __dir__)
abort "ios/App/App.xcodeproj introuvable : lancez d'abord « npm run preparer-ios »." unless File.exist?(PROJET)

projet = Xcodeproj::Project.open(PROJET)
app = projet.targets.find { |t| t.name == "App" } or abort "Cible « App » introuvable dans le projet."

# ----- Fichiers (recopiés à chaque passage) -----
dossier = File.join(RACINE, NOM)
FileUtils.mkdir_p(dossier)
%w[EssaiAchatsUITests.swift CozyMoney.storekit].each { |f| FileUtils.cp(File.join(SOURCE, f), File.join(dossier, f)) }

# ----- Cible de test (créée une seule fois) -----
cible = projet.targets.find { |t| t.name == NOM }
unless cible
  ios = app.build_configurations.first.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] || "15.0"
  cible = projet.new_target(:ui_test_bundle, NOM, :ios, ios)
  groupe = projet.main_group.new_group(NOM, NOM)
  cible.add_file_references([groupe.new_reference("EssaiAchatsUITests.swift")])
  cible.add_resources([groupe.new_reference("CozyMoney.storekit")])
  groupe.new_reference("#{NOM}.xctestplan")
  cible.add_dependency(app)
  cible.build_configurations.each do |c|
    c.build_settings.merge!(
      "TEST_TARGET_NAME" => "App",
      "PRODUCT_NAME" => "$(TARGET_NAME)",
      "PRODUCT_BUNDLE_IDENTIFIER" => "io.github.simojelloun.floussi.essaiachats",
      "GENERATE_INFOPLIST_FILE" => "YES",
      "SWIFT_VERSION" => "5.0",
      "CODE_SIGN_STYLE" => "Automatic",
      "TARGETED_DEVICE_FAMILY" => "1,2",
      "IPHONEOS_DEPLOYMENT_TARGET" => ios,
      "CURRENT_PROJECT_VERSION" => "1",
      "MARKETING_VERSION" => "1.0",
      "LD_RUNPATH_SEARCH_PATHS" => ["$(inherited)", "@executable_path/Frameworks", "@loader_path/Frameworks"]
    )
  end
  projet.save
  puts "iOS : cible de test « #{NOM} » ajoutée."
end
# Projet préparé quand l'appli s'appelait MoneyOasis : le magasin d'essai a changé de nom.
ancien = projet.files.find { |f| f.path == "MoneyOasis.storekit" }
if ancien
  ancien.path = "CozyMoney.storekit"
  projet.save
  FileUtils.rm_f(File.join(dossier, "MoneyOasis.storekit"))
end

# ----- Plan de test : c'est lui qui branche le magasin d'essai sur l'appli testée -----
plan = {
  "configurations" => [{ "id" => SecureRandom.uuid.upcase, "name" => "Essai des achats", "options" => {} }],
  "defaultOptions" => {
    "language" => "fr",
    "region" => "FR",
    "storeKitConfiguration" => "CozyMoney.storekit",
    "targetForVariableExpansion" => { "containerPath" => "container:App.xcodeproj", "identifier" => app.uuid, "name" => "App" }
  },
  "testTargets" => [{ "parallelizable" => false, "target" => { "containerPath" => "container:App.xcodeproj", "identifier" => cible.uuid, "name" => NOM } }],
  "version" => 1
}
File.write(File.join(dossier, "#{NOM}.xctestplan"), JSON.pretty_generate(plan) + "\n")

# ----- Schéma « EssaiAchats » : ▶ lance l'appli avec le magasin d'essai, Product › Test lance l'essai automatique -----
schema = Xcodeproj::XCScheme.new
schema.add_build_target(app)
schema.add_test_target(cible)
schema.set_launch_target(app)
schema.launch_action.xml_element.add_element("StoreKitConfigurationFileReference", "identifier" => "../../#{NOM}/CozyMoney.storekit")
schema.test_action.xml_element.add_element("TestPlans").add_element("TestPlanReference", "reference" => "container:#{NOM}/#{NOM}.xctestplan", "default" => "YES")
schema.save_as(PROJET, NOM, true)
puts "iOS : schéma « #{NOM} » prêt. Dans Xcode, choisissez ce schéma en haut de la fenêtre, puis ▶ (essai à la main) ou Product › Test (essai automatique)."
