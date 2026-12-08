Pod::Spec.new do |s|
  s.name         = 'CaseStorage'
  s.version      = '1.0.0'
  s.summary      = 'Excludes CaseDairy private storage from operating-system backup'
  s.description  = s.summary
  s.license      = { :type => 'Proprietary' }
  s.author       = 'CaseDairy'
  s.homepage     = 'https://expo.dev'
  s.platforms    = { :ios => '16.4' }
  s.source       = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift}'
end
