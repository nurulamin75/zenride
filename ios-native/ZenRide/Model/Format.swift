import Foundation

enum Day {
    private static let iso: DateFormatter = {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    static func string(_ d: Date) -> String { iso.string(from: d) }
    static func date(_ s: String) -> Date { iso.date(from: s) ?? .now }
    static var today: String { string(.now) }

    static func addMonths(_ s: String, _ m: Int) -> String {
        string(Calendar.current.date(byAdding: .month, value: m, to: date(s)) ?? date(s))
    }

    static func addDays(_ s: String, _ n: Int) -> String {
        string(Calendar.current.date(byAdding: .day, value: n, to: date(s)) ?? date(s))
    }

    static func daysBetween(_ a: String, _ b: String) -> Int {
        Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: date(a)), to: Calendar.current.startOfDay(for: date(b))).day ?? 0
    }

    /// "8 Dec", or "8 Dec 2025" outside the current year.
    static func short(_ s: String, withYear: Bool = false) -> String {
        let d = date(s)
        let sameYear = !withYear && Calendar.current.isDate(d, equalTo: .now, toGranularity: .year)
        return d.formatted(sameYear ? .dateTime.day().month(.abbreviated).locale(Lang.locale) : .dateTime.day().month(.abbreviated).year().locale(Lang.locale))
    }

    /// "December 2026" for a "yyyy-MM" key.
    static func month(_ key: String, wide: Bool = true) -> String {
        date(key + "-01").formatted(.dateTime.month(wide ? .wide : .abbreviated).year().locale(Lang.locale))
    }

    static func relative(_ days: Int) -> String {
        switch days {
        case 0: L("today")
        case 1: L("tomorrow")
        case -1: L("yesterday")
        case 2..<60: L("in %@ days", "\(days)")
        case 60...: L("in %@ months", "\(Int((Double(days) / 30).rounded()))")
        case (-59)...(-2): L("%@ days ago", "\(-days)")
        default: L("%@ months ago", "\(Int((Double(-days) / 30).rounded()))")
        }
    }
}

enum Num {
    static func n(_ v: Double, _ digits: Int = 0) -> String {
        v.formatted(.number.precision(.fractionLength(0...digits)).locale(Locale(identifier: "en_US")))
    }

    /// 950, 1.2k, 13k
    static func compact(_ v: Double) -> String {
        v >= 10000 ? "\(n(v / 1000))k" : v >= 1000 ? "\(n(v / 1000, 1))k" : n(v)
    }

    /// For text fields and CSV: no thousands separators.
    static func plain(_ v: Double, _ digits: Int = 2) -> String {
        n(v, digits).replacingOccurrences(of: ",", with: "")
    }

    static func money(_ v: Double, _ s: Settings, digits: Int? = nil) -> String {
        let d = digits ?? (abs(v) >= 1000 ? 0 : 2)
        return "\(v < 0 ? "−" : "")\(s.currency)\(n(abs(v), d))"
    }

    /// Lenient parse of what someone typed ("1,234.5").
    static func parse(_ text: String) -> Double? {
        Double(text.replacingOccurrences(of: ",", with: "").trimmingCharacters(in: .whitespaces))
    }
}

let currencies: [(value: String, label: String)] = [
    ("৳", "Taka (৳)"), ("₹", "Rupee (₹)"), ("Rs ", "Rupee (Rs)"), ("$", "Dollar ($)"),
    ("€", "Euro (€)"), ("£", "Pound (£)"), ("RM ", "Ringgit (RM)"), ("AED ", "Dirham (AED)"),
]
