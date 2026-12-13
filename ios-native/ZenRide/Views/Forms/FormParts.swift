import SwiftUI

/// Number field that keeps the user's text (so "4." or "4,5" don't get reformatted while typing).
struct NumberField: View {
    let title: String
    @Binding var text: String
    var unit: String? = nil
    var prompt: String = "0"
    var body: some View {
        LabeledContent {
            HStack(spacing: 6) {
                TextField(title, text: $text, prompt: Text(prompt))
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                    .monospacedDigit()
                if let unit { Text(unit).foregroundStyle(.secondary) }
            }
        } label: { Text(title) }
    }
}

/// A gentle warning when a reading doesn't fit the vehicle's history. Never blocks saving.
struct OdometerWarning: View {
    @Environment(Store.self) private var store
    let vehicleId: String
    let odometer: Double?
    let date: Date
    var excluding: String?

    var body: some View {
        if let odometer, let issue = store.data.checkOdometer(vehicleId, odometer: odometer, date: Day.string(date), excluding: excluding) {
            Label(message(issue), systemImage: "exclamationmark.triangle")
                .font(.footnote)
                .foregroundStyle(Color.warnText)
        }
    }

    private func message(_ issue: OdoIssue) -> String {
        let unit = store.settings.distanceUnit.rawValue
        return switch issue {
        case let .below(prev): L("Lower than the previous reading (%@)", Num.n(prev))
        case let .above(next): L("Higher than a later reading (%@)", Num.n(next))
        case let .jump(distance, days): L("%@ in %@ days — check the reading", "\(Num.n(distance)) \(unit)", "\(days)")
        }
    }
}

extension String {
    var nilIfBlank: String? {
        let t = trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? nil : t
    }
}
