#!/usr/bin/env ruby
# frozen_string_literal: true

# Normaliza os .pbxproj gerados pelo CocoaPods antes do build iOS com xtool.
# CocoaPods 1.17 grava ATTRIBUTES = (Project, ) para headers de pods sem framework
# e para umbrella headers (visibilidade padrao de header no Xcode), mas o parser
# XcodeProj 9.17.6 usado pelo xtool 2.0.0-beta.6 so aceita os tokens Public,
# Private, Weak, CodeSignOnCopy, RemoveHeadersOnCopy, Client, Server,
# no_codegen, codegen, public_codegen, private_codegen, project_codegen e
# Required. Remover apenas "Project" mantem a visibilidade padrao de header;
# qualquer outro token desconhecido falha explicito para nao mascarar uma
# incompatibilidade nova.

require "xcodeproj"

ALLOWED_ATTRIBUTES = %w[
  Public Private Weak CodeSignOnCopy RemoveHeadersOnCopy Client Server
  no_codegen codegen public_codegen private_codegen project_codegen Required
].freeze

MIN_IPHONEOS_DEPLOYMENT_TARGET = Gem::Version.new("15.0")

root = ARGV[0] || "ios"
projects = Dir.glob(File.join(root, "**", "*.xcodeproj", "project.pbxproj")).sort.map { |pbxproj| File.dirname(pbxproj) }
abort "normalize-pods-pbxproj: nenhum .xcodeproj encontrado em #{root}" if projects.empty?

total_removed = 0
low_targets = []
projects.each do |path|
  project = Xcodeproj::Project.open(path)
  removed = 0
  seen = []
  project.objects.each do |obj|
    next unless obj.is_a?(Xcodeproj::Project::Object::PBXBuildFile)

    settings = obj.settings
    next unless settings.is_a?(Hash) && settings["ATTRIBUTES"].is_a?(Array)

    attrs = settings["ATTRIBUTES"]
    cleaned = attrs.reject { |a| a == "Project" }
    seen.concat(cleaned)
    removed += attrs.length - cleaned.length
    if cleaned.empty?
      settings.delete("ATTRIBUTES")
      obj.settings = nil if settings.empty?
    else
      settings["ATTRIBUTES"] = cleaned
    end
  end
  unknown = (seen.uniq - ALLOWED_ATTRIBUTES).sort
  abort "normalize-pods-pbxproj: tokens ATTRIBUTES desconhecidos em #{path}: #{unknown.join(', ')}" unless unknown.empty?

  project.save if removed.positive?
  project.targets.each do |target|
    target.build_configurations.each do |config|
      value = config.build_settings["IPHONEOS_DEPLOYMENT_TARGET"]
      next if value.nil? || value.to_s.empty?
      if Gem::Version.new(value.to_s) < MIN_IPHONEOS_DEPLOYMENT_TARGET
        low_targets << "#{File.basename(path)}:#{target.name}:#{config.name}=#{value}"
      end
    end
  end
  puts "pbxproj=#{path} project_tokens_removidos=#{removed} tokens_attrs=#{seen.uniq.sort.join(',')}"
  total_removed += removed
end

abort "normalize-pods-pbxproj: nenhum token Project removido (esperado no Pods.xcodeproj gerado pelo CocoaPods 1.17)" if total_removed.zero?
abort "normalize-pods-pbxproj: IPHONEOS_DEPLOYMENT_TARGET abaixo de #{MIN_IPHONEOS_DEPLOYMENT_TARGET}: #{low_targets.join(', ')}" unless low_targets.empty?

puts "pods_pbxproj_normalizado=ok (xcodeproj=#{projects.length}, project_tokens_removidos=#{total_removed}, iphoneos_deployment_target_min_ok=true)"
