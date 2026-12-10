import SwiftUI

enum Entry: Identifiable, Hashable {
    case fuel(FuelLog), service(ServiceLog)
    var id: String { switch self { case let .fuel(f): f.id; case let .service(s): s.id } }
    var date: String { switch self { case let .fuel(f): f.date; case let .service(s): s.date } }
    var odometer: Double { switch self { case let .fuel(f): f.odometer; case let .service(s): s.odometer } }
    var created: Double { switch self { case let .fuel(f): f.createdAt; case let .service(s): s.createdAt } }
    var amount: Double { switch self { case let .fuel(f): f.total; case let .service(s): s.cost } }

    static func sorted(_ list: [Entry]) -> [Entry] {
        list.sorted { ($0.date, $0.odometer, $0.created) > ($1.date, $1.odometer, $1.created) }
    }
}

struct EntryRow: View {
    @Environment(Store.self) private var store
    let entry: Entry
    var economy: Double?

    var body: some View {
        let s = store.settings
        HStack(spacing: 14) {
            switch entry {
            case let .fuel(f):
                Bubble(symbol: "fuelpump", size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(Num.money(f.total, s)).font(.headline).monospacedDigit()
                    Text("\(Num.n(f.volume, 2)) \(s.volumeUnit == .L ? "Litre" : "gal")\(f.full ? " · full" : "")")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text(Day.short(f.date)).font(.subheadline.weight(.medium))
                    Text(economy.map { "\(Num.n($0, 1)) \(s.economyUnit)" } ?? "\(Num.n(f.odometer)) \(s.distanceUnit.rawValue)")
                        .font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
                }
            case let .service(v):
                Bubble(symbol: v.kind.symbol, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(v.displayTitle).font(.headline)
                    Text(v.cost > 0 ? Num.money(v.cost, s) : "No cost").font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text(Day.short(v.date)).font(.subheadline.weight(.medium))
                    Text("\(Num.n(v.odometer)) \(s.distanceUnit.rawValue)").font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
                }
            }
        }
        .padding(.vertical, 2)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Opens to edit")
    }
}
