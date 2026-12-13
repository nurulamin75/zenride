import SwiftUI

/// Odometer as the big number, with this month's mileage and spend inside the card.
struct SummaryCard: View {
    @Environment(Store.self) private var store
    let monthKey: String
    let stats: VehicleStats
    let spent: Double
    let ridden: Double

    var body: some View {
        let s = store.settings
        let unit = s.distanceUnit.rawValue
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                Bubble(symbol: "gauge.with.needle")
                Text(Day.month(monthKey)).font(.headline)
                Spacer(minLength: 8)
                if ridden > 0 {
                    Text("\(Num.n(ridden)) \(unit)")
                        .font(.subheadline.weight(.medium))
                        .padding(.horizontal, 14).padding(.vertical, 7)
                        .background(Color(.systemBackground), in: .capsule)
                }
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(Num.n(stats.odometer)).font(.system(size: 54, weight: .semibold, design: .rounded)).monospacedDigit()
                Text(unit).foregroundStyle(.secondary)
            }
            .padding(.top, 16)
            HStack(spacing: 8) {
                chip(stats.estimated ? L("Avg. mileage ≈") : L("Avg. mileage"),
                     value: stats.avgEconomy.map { Num.n($0, 1) } ?? "—",
                     unit: s.economyUnit)
                chip(L("Last mileage"),
                     value: stats.lastEconomy.map { Num.n($0, 1) } ?? "—",
                     unit: s.economyUnit)
                chip(L("This month"), value: Num.money(spent, s), unit: L("spent"))
            }
            .padding(.top, 16)
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.lilac, in: .rect(cornerRadius: 30, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func chip(_ title: String, value: String, unit: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.caption).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
            Text(value).font(.body.weight(.semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
            Text(unit).font(.caption).foregroundStyle(.secondary).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12).padding(.vertical, 12)
        .background(Color(.systemBackground), in: .rect(cornerRadius: 22, style: .continuous))
    }
}
