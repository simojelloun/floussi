# Floussi : ajoute une fois la cible « FloussiWidgetExtension » (widget de l'écran d'accueil) au projet Xcode,
# à la place des étapes faites à la main dans Xcode (voir WIDGET.md).
# Usage (depuis mobile/) :  gem install --user-install xcodeproj   puis   npm run widget-ios
# Le script peut être relancé sans risque : il ne fait rien si la cible existe déjà.
# Ensuite : « npm run mettre-a-jour » copie le code du widget, et il reste seulement à choisir votre Team dans Xcode
# (Signing & Capabilities) pour les cibles App et FloussiWidgetExtension avant d'installer sur un iPhone.
require "fileutils"
require "xcodeproj"

GROUPE  = "group.io.github.simojelloun.floussi"
APP_ID  = "io.github.simojelloun.floussi"
NOM     = "FloussiWidget"
CIBLE   = "FloussiWidgetExtension"
RACINE  = File.expand_path("../ios/App", __dir__)
PROJET  = File.join(RACINE, "App.xcodeproj")

abort "ios/App/App.xcodeproj introuvable : lancez d'abord « npm run preparer-ios »." unless File.exist?(PROJET)
projet = Xcodeproj::Project.open(PROJET)
app = projet.targets.find { |t| t.name == "App" } or abort "Cible « App » introuvable dans le projet."
if projet.targets.any? { |t| t.name == CIBLE }
  puts "iOS : la cible #{CIBLE} existe déjà, rien à faire."
  exit
end

def entitlements(chemin)
  File.write(chemin, <<~XML)
    <?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
    <plist version="1.0">
    <dict>
    	<key>com.apple.security.application-groups</key>
    	<array>
    		<string>#{GROUPE}</string>
    	</array>
    </dict>
    </plist>
  XML
end

# ----- Fichiers du widget -----
dossier = File.join(RACINE, NOM)
FileUtils.mkdir_p(dossier)
File.write(File.join(dossier, "#{NOM}Bundle.swift"), <<~SWIFT)
  // Point d'entrée du widget Floussi (le widget lui-même est dans FloussiWidget.swift, recopié par « npm run mettre-a-jour »).
  import SwiftUI
  import WidgetKit

  @main
  struct FloussiWidgetBundle: WidgetBundle {
      var body: some Widget { FloussiWidget() }
  }
SWIFT
source = File.expand_path("../natif/ios/FloussiWidget/FloussiWidget.swift", __dir__)
FileUtils.cp(source, File.join(dossier, "#{NOM}.swift"))
File.write(File.join(dossier, "Info.plist"), <<~XML)
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0">
  <dict>
  	<key>NSExtension</key>
  	<dict>
  		<key>NSExtensionPointIdentifier</key>
  		<string>com.apple.widgetkit-extension</string>
  	</dict>
  </dict>
  </plist>
XML
entitlements(File.join(dossier, "#{NOM}.entitlements"))

# ----- Groupe d'applis partagé pour l'appli -----
app_ent = File.join(RACINE, "App", "App.entitlements")
entitlements(app_ent) unless File.exist?(app_ent)
groupe_app = projet.main_group.children.find { |g| g.display_name == "App" } || projet.main_group
groupe_app.new_reference("App.entitlements") unless groupe_app.files.any? { |f| f.path == "App.entitlements" }
app.build_configurations.each { |c| c.build_settings["CODE_SIGN_ENTITLEMENTS"] = "App/App.entitlements" }

# ----- Cible du widget -----
ios = app.build_configurations.first.build_settings["IPHONEOS_DEPLOYMENT_TARGET"] || "15.0"
cible = projet.new_target(:app_extension, CIBLE, :ios, ios)
cible.product_reference.name = "#{CIBLE}.appex"
groupe = projet.main_group.new_group(NOM, NOM)
[ "#{NOM}Bundle.swift", "#{NOM}.swift" ].each { |f| cible.add_file_references([groupe.new_reference(f)]) }
groupe.new_reference("Info.plist")
groupe.new_reference("#{NOM}.entitlements")
cible.add_system_framework(%w[WidgetKit SwiftUI])

team = app.build_configurations.first.build_settings["DEVELOPMENT_TEAM"]
cible.build_configurations.each do |c|
  s = c.build_settings
  s["PRODUCT_NAME"] = "$(TARGET_NAME)"
  s["PRODUCT_BUNDLE_IDENTIFIER"] = "#{APP_ID}.#{NOM}"
  s["INFOPLIST_FILE"] = "#{NOM}/Info.plist"
  s["GENERATE_INFOPLIST_FILE"] = "YES"
  s["INFOPLIST_KEY_CFBundleDisplayName"] = "Floussi"
  s["INFOPLIST_KEY_NSHumanReadableCopyright"] = ""
  s["CODE_SIGN_ENTITLEMENTS"] = "#{NOM}/#{NOM}.entitlements"
  s["CODE_SIGN_STYLE"] = "Automatic"
  s["DEVELOPMENT_TEAM"] = team if team
  s["SWIFT_VERSION"] = "5.0"
  s["TARGETED_DEVICE_FAMILY"] = "1"
  s["SKIP_INSTALL"] = "YES"
  s["CURRENT_PROJECT_VERSION"] = "1"
  s["LD_RUNPATH_SEARCH_PATHS"] = ["$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks"]
end
# Le widget doit porter la même version que l'appli (sinon l'App Store refuse l'envoi).
%w[MARKETING_VERSION CURRENT_PROJECT_VERSION].each do |k|
  v = app.build_configurations.first.build_settings[k]
  cible.build_configurations.each { |c| c.build_settings[k] = v } if v
end

# ----- L'appli embarque le widget -----
app.add_dependency(cible)
phase = app.copy_files_build_phases.find { |p| p.name == "Embed Foundation Extensions" } ||
        app.new_copy_files_build_phase("Embed Foundation Extensions")
phase.symbol_dst_subfolder_spec = :plug_ins
fichier = phase.add_file_reference(cible.product_reference, true)
fichier.settings = { "ATTRIBUTES" => ["RemoveHeadersOnCopy"] }

projet.save
puts "iOS : cible #{CIBLE} ajoutée (groupe d'applis #{GROUPE} sur App et sur le widget)."
puts "      Avant d'installer sur un iPhone : choisissez votre Team dans Xcode > Signing & Capabilities, pour App et pour #{CIBLE}."
