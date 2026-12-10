import Foundation
import Observation

/// Single source of truth. Persists `AppData` as JSON in Application Support
/// (the same document the web app keeps in IndexedDB).
@MainActor
@Observable
final class Store {
    private(set) var data = AppData()
    private(set) var loaded = false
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
        let e = JSONEncoder()
        if pretty { e.outputFormatting = [.prettyPrinted, .sortedKeys] }
        return (try? e.encode(data)) ?? Data()
    }

    // MARK: Actions

    func save(_ v: Vehicle) {
        mutate { d in
            if let i = d.vehicles.firstIndex(where: { $0.id == v.id }) {
                d.vehicles[i] = v
            } else {
                d.vehicles.append(v)
                d.settings.activeVehicleId = v.id
            }
            if d.settings.activeVehicleId == nil { d.settings.activeVehicleId = v.id }
        }
    }

    func deleteVehicle(_ id: String) {
        mutate { d in
            d.vehicles.removeAll { $0.id == id }
            d.fuel.removeAll { $0.vehicleId == id }
            d.services.removeAll { $0.vehicleId == id }
            if d.settings.activeVehicleId == id { d.settings.activeVehicleId = d.vehicles.first?.id }
        }
    }

    func save(_ f: FuelLog) {
        mutate { d in
            if let i = d.fuel.firstIndex(where: { $0.id == f.id }) { d.fuel[i] = f } else { d.fuel.append(f) }
        }
    }

    func deleteFuel(_ id: String) { mutate { $0.fuel.removeAll { $0.id == id } } }

    func save(_ s: ServiceLog) {
        mutate { d in
            if let i = d.services.firstIndex(where: { $0.id == s.id }) { d.services[i] = s } else { d.services.append(s) }
        }
    }

    func deleteService(_ id: String) { mutate { $0.services.removeAll { $0.id == id } } }

    func update(_ change: (inout Settings) -> Void) { mutate { change(&$0.settings) } }

    func setActive(_ id: String) { update { $0.activeVehicleId = id } }

    /// Replace everything (restore). Does not trigger a backup.
    func replaceAll(with new: AppData) {
        data = new
        persist()
    }
}
