import Foundation

/// In-app language. SwiftUI resolves string literals against the system language,
/// so UI text goes through `L(_:)`, which reads the chosen `.lproj` directly and
/// switches the moment the setting changes.
enum Lang {
    nonisolated(unsafe) private static var bundle: Bundle?
    nonisolated(unsafe) private(set) static var code = "en"

    static func set(_ language: String) {
        guard language != code else { return }
        code = language
        bundle = Bundle.main.path(forResource: language, ofType: "lproj").flatMap(Bundle.init(path:))
    }

    /// Latin digits keep numbers consistent with `Num`, which always formats in en_US.
    static var locale: Locale { locale(code) }
    static func locale(_ language: String) -> Locale {
        Locale(identifier: language == "bn" ? "bn_BD@numbers=latn" : "en_\(Locale.current.region?.identifier ?? "GB")")
    }

    static func string(_ key: String) -> String {
        bundle?.localizedString(forKey: key, value: key, table: nil) ?? key
    }
}

/// Localized text for a key written in English. `%@` placeholders take string arguments.
func L(_ key: String, _ args: String...) -> String {
    let s = Lang.string(key)
    return args.isEmpty ? s : String(format: s, arguments: args)
}
