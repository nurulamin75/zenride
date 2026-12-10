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

    static func daysBetween(_ a: String, _ b: String) -> Int {
        Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: date(a)), to: Calendar.current.startOfDay(for: date(b))).day ?? 0
    }

    /// "8 Dec", or "8 Dec 2025" outside the current year.
    static func short(_ s: String) -> String {
        let d = date(s)
        let sameYear = Calendar.current.isDate(d, equalTo: .now, toGranularity: .year)
        return d.formatted(sameYear ? .dateTime.day().month(.abbreviated) : .dateTime.day().month(.abbreviated).year())
    }

    static func relative(_ days: Int) -> String {
        switch days {
        case 0: "today"
        case 1: "tomorrow"
        case -1: "yesterday"
        case 2..<60: "in \(days) days"
        case 60...: "in \(Int((Double(days) / 30).rounded())) months"
        case (-59)...(-2): "\(-days) days ago"
        default: "\(Int((Double(-days) / 30).rounded())) months ago"
        }
    }
}

enum Num {
    static func n(_ v: Double, _ digits: Int = 0) -> String {
        v.formatted(.number.precision(.fractionLength(0...digits)).locale(Locale(identifier: "en_US")))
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
