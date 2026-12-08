import ExpoModulesCore
import Foundation

public class CaseStorageModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CaseStorage")

    AsyncFunction("excludeFromBackup") { (uri: String) in
      guard var url = URL(string: uri), url.isFileURL else {
        throw InvalidStorageDirectoryException()
      }
      var attributes = URLResourceValues()
      attributes.isExcludedFromBackup = true
      try url.setResourceValues(attributes)
    }
  }
}

private final class InvalidStorageDirectoryException: Exception, @unchecked Sendable {
  override var reason: String { "The private storage directory is invalid." }
}
