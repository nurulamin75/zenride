import Foundation
import Observation

/// Single source of truth. Persists `AppData` as JSON in Application Support
/// (the same document the web app keeps in IndexedDB).
@MainActor
@Observable
final class Store {
    private(set) var data = AppData() { didSet { Lang.set(data.settings.language.rawValue) } }
    private(set) var loaded = false
    /// Bumped on every change, including restores and merges.
    private(set) var revision = 0
    /// Called after every user change (not after a restore) — drives auto-backup.
    @ObservationIgnored var onChange: (() -> Void)?

    nonisolated private static var fileURL: URL {
        let dir = URL.applicationSupportDirectory
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appending(path: "zenride.json")
    }

    init() { load() }

    private func load() {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-demo") { data = Demo.data(); loaded = true; return }
        #endif
        if let raw = try? Data(contentsOf: Self.fileURL), let decoded = try? JSONDecoder().decode(AppData.self, from: raw) {
            data = decoded
        }
        loaded = true
    }

    private func persist() {
        revision += 1
        let snapshot = data
        Task.detached(priority: .utility) {
            if let raw = try? JSONEncoder().encode(snapshot) {
                try? raw.write(to: Store.fileURL, options: [.atomic, .completeFileProtection])
            }
        }
    }

    private func mutate(_ change: (inout AppData) -> Void) {
        change(&data)
        data.updatedAt = nowMs()
        persist()
        onChange?()
    }

    // MARK: Read helpers

    var settings: Settings { data.settings }
    var activeVehicle: Vehicle? {
        data.vehicles.first { $0.id == data.settings.activeVehicleId } ?? data.vehicles.first
    }

    func encoded(pretty: Bool = false) -> Data {
        Self.encode(data, pretty: pretty)
    }

    static func encode(_ data: AppData, pretty: Bool = false) -> Data {
        let e = JSONEncoder()
        if pretty { e.outputFormatting = [.prettyPrinted, .sortedKeys] }
        return (try? e.encode(data)) ?? Data()
    }

    // MARK: Actions

    private static func upsert<T: Record>(_ items: inout [T], _ item: T) {
        var stamped = item
        stamped.updatedAt = nowMs()
        if let i = items.firstIndex(where: { $0.id == item.id }) { items[i] = stamped } else { items.append(stamped) }
    }

    private static func tombstone(_ d: inout AppData, _ ids: [String]) {
        let now = nowMs()
        for id in ids { d.deleted[id] = now }
    }

    func save(_ v: Vehicle) {
        mutate { d in
            // Older fill-ups have no fuel of their own, so they follow the vehicle. The first time
            // that vehicle is named as something other than petrol (or later, when a petrol car is
            // converted to CNG), pin those fills to what they were. Same rule as src/lib/store.ts.
            if let prev = d.vehicles.first(where: { $0.id == v.id }), prev.mainFuel != v.mainFuel {
                let was = prev.mainFuel
                let now = nowMs()
                for i in d.fuel.indices where d.fuel[i].vehicleId == v.id && d.fuel[i].fuelType == nil {
                    d.fuel[i].fuelType = was
                    d.fuel[i].updatedAt = now
                }
            }
            if !d.vehicles.contains(where: { $0.id == v.id }) { d.settings.activeVehicleId = v.id }
            Self.upsert(&d.vehicles, v)
            if d.settings.activeVehicleId == nil { d.settings.activeVehicleId = v.id }
        }
    }

    func deleteVehicle(_ id: String) {
        mutate { d in
            func owned<T: VehicleRecord>(_ xs: [T]) -> [String] { xs.filter { $0.vehicleId == id }.map(\.id) }
            Self.tombstone(&d, [id] + owned(d.fuel) + owned(d.services) + owned(d.expenses) + owned(d.trips))
            d.vehicles.removeAll { $0.id == id }
            d.fuel.removeAll { $0.vehicleId == id }
            d.services.removeAll { $0.vehicleId == id }
            d.expenses.removeAll { $0.vehicleId == id }
            d.trips.removeAll { $0.vehicleId == id }
            // The files stay in Drive, so keep their records as personal papers rather than orphaning them.
            let now = nowMs()
            for i in d.docs.indices where d.docs[i].vehicleId == id {
                d.docs[i].vehicleId = nil
                d.docs[i].updatedAt = now
            }
            if d.settings.activeVehicleId == id { d.settings.activeVehicleId = d.vehicles.first?.id }
        }
    }

    func save(_ f: FuelLog) { mutate { Self.upsert(&$0.fuel, f) } }
    func save(_ s: ServiceLog) { mutate { Self.upsert(&$0.services, s) } }
    func save(_ x: ExpenseLog) { mutate { Self.upsert(&$0.expenses, x) } }
    func save(_ t: Trip) { mutate { Self.upsert(&$0.trips, t) } }
    func save(_ doc: RideDocument) { mutate { Self.upsert(&$0.docs, doc) } }

    func deleteFuel(_ id: String) { mutate { $0.fuel.removeAll { $0.id == id }; Self.tombstone(&$0, [id]) } }
    func deleteService(_ id: String) { mutate { $0.services.removeAll { $0.id == id }; Self.tombstone(&$0, [id]) } }
    func deleteExpense(_ id: String) { mutate { $0.expenses.removeAll { $0.id == id }; Self.tombstone(&$0, [id]) } }
    func deleteTrip(_ id: String) { mutate { $0.trips.removeAll { $0.id == id }; Self.tombstone(&$0, [id]) } }
    func deleteDoc(_ id: String) { mutate { $0.docs.removeAll { $0.id == id }; Self.tombstone(&$0, [id]) } }

    func update(_ change: (inout Settings) -> Void) { mutate { change(&$0.settings) } }

    func setActive(_ id: String) { update { $0.activeVehicleId = id } }

    /// Replace everything (restore). Does not trigger a backup.
    func replaceAll(with new: AppData) {
        data = new
        persist()
    }
}
