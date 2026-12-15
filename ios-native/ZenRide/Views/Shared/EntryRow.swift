import SwiftUI

enum Entry: Identifiable, Hashable {
    case fuel(FuelLog), service(ServiceLog), expense(ExpenseLog), trip(Trip)

    private var record: any VehicleRecord {
        switch self {
        case let .fuel(f): f
        case let .service(s): s
        case let .expense(x): x
        case let .trip(t): t
        }
    }
    var id: String { record.id }
    var date: String { record.date }
    var created: Double { record.createdAt }
    var odometer: Double {
        switch self {
        case let .fuel(f): f.odometer
        case let .service(s): s.odometer
        case let .expense(x): x.odometer ?? 0
        case let .trip(t): t.endOdometer
        }
    }
    var amount: Double {
        switch self {
        case let .fuel(f): f.total
        case let .service(s): s.cost
        case let .expense(x): x.amount
        case .trip: 0
        }
    }

    static func sorted(_ list: [Entry]) -> [Entry] {
        list.sorted { ($0.date, $0.odometer, $0.created) > ($1.date, $1.odometer, $1.created) }
    }

    static func all(_ d: AppData, _ vehicleId: String) -> [Entry] {
        d.fuel(for: vehicleId).map(Entry.fuel) + d.services(for: vehicleId).map(Entry.service)
            + d.expenses(for: vehicleId).map(Entry.expense) + d.trips(for: vehicleId).map(Entry.trip)
    }
}

struct EntryRow: View {
    @Environment(Store.self) private var store
    let entry: Entry
    var economy: Double?

    var body: some View {
        let s = store.settings
        let km = s.distanceUnit.rawValue
        HStack(spacing: 14) {
            switch entry {
            case let .fuel(f):
                let v = store.data.vehicles.first { $0.id == f.vehicleId }
                let fuel = f.fuel(v)
                let vu = fuel.unit(s)
                // Name the fuel only where it can differ between fill-ups.
                let name = (v?.fuels.count ?? 1) > 1 ? " · \(fuel.label)" : ""
                row("fuelpump", Num.money(f.total, s), "\(Num.n(f.volume, 2)) \(vu == "L" ? L("Litre") : vu)\(name)\(f.full ? " · \(L("full"))" : "")",
                    f.date, economy.map { "\(Num.n($0, 1)) \(fuel.economyUnit(s))" } ?? "\(Num.n(f.odometer)) \(km)", photo: f.photo != nil)
            case let .service(v):
                row(v.kind.symbol, v.displayTitle, v.cost > 0 ? Num.money(v.cost, s) : L("No cost"), v.date, "\(Num.n(v.odometer)) \(km)", photo: v.photo != nil)
            case let .expense(x):
                row(x.kind.symbol, x.displayTitle, Num.money(x.amount, s), x.date, x.odometer.map { "\(Num.n($0)) \(km)" } ?? "", photo: x.photo != nil)
            case let .trip(t):
                let time = t.startedAt.flatMap { a in t.endedAt.map { Ride.clock(($0 - a) / 1000) } }
                row(t.isGPS ? "map" : "point.topleft.down.to.point.bottomright.curvepath", "\(Num.n(t.distance, t.isGPS ? 1 : 0)) \(km)",
                    [t.purpose.label, t.note, time].compactMap { $0 }.joined(separator: " · "),
                    t.date, "\(Num.n(t.endOdometer)) \(km)")
            }
        }
        .padding(.vertical, 2)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
        .accessibilityHint(L("Opens to edit"))
    }

    @ViewBuilder
    private func row(_ symbol: String, _ title: String, _ detail: String, _ date: String, _ trailing: String, photo: Bool = false) -> some View {
        Bubble(symbol: symbol, size: 44)
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                Text(title).font(.headline).monospacedDigit()
                if photo { Image(systemName: "paperclip").font(.caption).foregroundStyle(.secondary).accessibilityLabel(L("Has photo")) }
            }
            Text(detail).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 2) {
            Text(Day.short(date)).font(.subheadline.weight(.medium))
            Text(trailing).font(.subheadline).foregroundStyle(.secondary).monospacedDigit()
        }
    }
}
