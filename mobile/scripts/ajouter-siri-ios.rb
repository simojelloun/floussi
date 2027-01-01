# CozyMoney : ajoute la commande Siri « Ajoute une dépense dans CozyMoney » à la cible App du projet Xcode (voir WIDGET.md).
# Usage (depuis mobile/) :  gem install --user-install xcodeproj   puis   npm run siri-ios   (« npm run widget-ios » le fait aussi)
# Le script peut être relancé sans risque : il n'ajoute rien qui soit déjà présent. Rien à régler dans Xcode, aucune autorisation Apple.
require "fileutils"
require "xcodeproj"

RACINE = File.expand_path("../ios/App", __dir__)
PROJET = File.join(RACINE, "App.xcodeproj")
SOURCE = File.expand_path("../natif/ios/Siri", __dir__)
LANGUES = %w[en fr es ar]
abort "ios/App/App.xcodeproj introuvable : lancez d'abord « npm run preparer-ios »." unless File.exist?(PROJET)

projet = Xcodeproj::Project.open(PROJET)
app = projet.targets.find { |t| t.name == "App" } or abort "Cible « App » introuvable dans le projet."
dossier = File.join(RACINE, "App", "Siri")
FileUtils.mkdir_p(dossier)
FileUtils.cp_r(File.join(SOURCE, "."), dossier)

parent = projet.main_group.children.find { |g| g.display_name == "App" } or abort "Groupe « App » introuvable dans le projet."
groupe = parent.children.find { |g| g.display_name == "Siri" } || parent.new_group("Siri", "Siri")

%w[AjouterDepense.swift NoterBanque.swift].each do |nom|
  code = groupe.files.find { |f| f.path == nom } || groupe.new_reference(nom)
  app.add_file_references([code]) unless app.source_build_phase.files_references.include?(code)
end

%w[Localizable.strings AppShortcuts.strings].each do |nom|
  textes = groupe.children.find { |g| g.display_name == nom } || groupe.new_variant_group(nom)
  LANGUES.each do |l|
    chemin = "#{l}.lproj/#{nom}"
    next if textes.files.any? { |f| f.path == chemin }
    textes.new_reference(chemin).name = l
  end
  app.add_resources([textes]) unless app.resources_build_phase.files_references.include?(textes)
end
projet.root_object.known_regions = (projet.root_object.known_regions + LANGUES).uniq

projet.save
puts "iOS : commande Siri « Ajoute une dépense dans CozyMoney » et action « Proposer une dépense depuis ma banque » ajoutées à l'appli."
