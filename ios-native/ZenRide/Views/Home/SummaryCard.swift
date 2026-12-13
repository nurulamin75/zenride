import SwiftUI

/// This month at a glance: mileage, spend and the next oil change.
struct SummaryCard: View {
    @Environment(Store.self) private var store
    let monthKey: String
    let stats: VehicleStats
    let spent: Double
    let ridden: Double
    let oil: Reminder
    let onOil: () -> Void

    var body: some View {
        let s = store.settings
        let unit = s.distanceUnit.rawValue
        VStack(spacing: 0) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(Day.month(monthKey)).font(.title3.weight(.bold))
                    Text(L("Odometer") + " \(Num.n(stats.odometer)) \(unit)").font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
                }
                Spacer(minLength: 0)
                if ridden > 0 {
                    Label(L("Ridden %@", "\(Num.n(ridden)) \(unit)"), systemImage: "road.lanes")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Color.skyBar)
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background(Color.sky, in: .capsule)
                }
            }
            .padding(.horizontal, 20).padding(.top, 20).padding(.bottom, 16)

            Divider()

            HStack(spacing: 0) {
                column(stats.estimated ? L("Average ≈") : L("Average"),
                       stats.avgEconomy.map { Num.n($0, 1) } ?? "—",
                       tint: stats.avgEconomy == nil ? .secondary : .okText,
                       caption: s.economyUnit)
                Divider()
                column(L("Spent"), s.currency + Num.compact(spent), tint: .primary, caption: L("This month"))
                Divider()
                Button(action: onOil) { oilColumn(unit) }.buttonStyle(.plain)
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .background(Color(.systemBackground), in: .rect(cornerRadius: 28, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).stroke(Color(.separator).opacity(0.5), lineWidth: 1))
    }

    private func oilColumn(_ unit: String) -> some View {
        guard oil.state != .unknown else {
            return column(L("Oil change"), "—", tint: .secondary, caption: L("Not set"))
        }
        let byDistance = oil.remainingDistance != nil
        let left = oil.remainingDistance ?? Double(oil.remainingDays ?? 0)
        let interval = oil.dueDistance.flatMap { due in oil.last.map { due - $0.odometer } }
        let tint: Color = oil.state == .due ? .dangerFill : oil.state == .soon ? .warnText : .primary
        return column(left < 0 ? L("Oil overdue") : L("Oil change in"),
                      byDistance ? "\(Num.compact(abs(left))) \(unit)" : L("%@ days", Num.n(abs(left))),
                      tint: tint,
                      caption: byDistance && interval != nil ? L("of %@", "\(Num.n(interval ?? 0)) \(unit)") : L("%@%% used", Num.n(oil.progress * 100)),
                      progress: oil.progress,
                      bar: tint == .primary ? .okText : tint)
    }

    private func column(_ title: String, _ value: String, tint: Color, caption: String, progress: Double? = nil, bar: Color = .okText) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
            Text(value).font(.title2.weight(.bold)).monospacedDigit().foregroundStyle(tint).lineLimit(1).minimumScaleFactor(0.6)
            if let progress {
                Capsule().fill(Color(.systemFill)).frame(height: 4)
                    .overlay(alignment: .leading) {
                        GeometryReader { g in Capsule().fill(bar).frame(width: g.size.width * min(1, progress)) }
                    }
            }
            Text(caption).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14).padding(.vertical, 16)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}
