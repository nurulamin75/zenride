import Foundation

// Port of mergeData / differs in src/lib/store.ts.

extension AppData {
    /// Combines two copies of the log, record by record: the newer edit wins and
    /// deletions on either side stick. Settings stay this device's own, unless the
    /// device is still empty.
    static func merge(local: AppData, remote: AppData) -> AppData {
        let deleted = remote.deleted.merging(local.deleted, uniquingKeysWith: max)
        var out = AppData()
        out.vehicles = mergeList(local.vehicles, remote.vehicles, deleted)
        out.fuel = mergeList(local.fuel, remote.fuel, deleted)
        out.services = mergeList(local.services, remote.services, deleted)
        out.expenses = mergeList(local.expenses, remote.expenses, deleted)
        out.trips = mergeList(local.trips, remote.trips, deleted)
        out.docs = mergeList(local.docs, remote.docs, deleted)
        out.deleted = deleted
        var settings = local.vehicles.isEmpty ? remote.settings : local.settings
        if !out.vehicles.contains(where: { $0.id == settings.activeVehicleId }) { settings.activeVehicleId = out.vehicles.first?.id }
        out.settings = settings
        out.updatedAt = max(local.updatedAt, remote.updatedAt)
        return out
    }

    private static func mergeList<T: Record>(_ local: [T], _ remote: [T], _ deleted: [String: Double]) -> [T] {
        var order: [String] = []
        var byId: [String: T] = [:]
        // Local goes last so it wins a tie.
        for x in remote + local {
            if let cur = byId[x.id] {
                if x.stamp >= cur.stamp { byId[x.id] = x }
            } else {
                order.append(x.id)
                byId[x.id] = x
            }
        }
        // An edit made after the deletion (on another device) keeps the record alive.
        return order.compactMap { byId[$0] }.filter { x in deleted[x.id].map { $0 < x.stamp } ?? true }
    }

    /// True when merging changed anything that lives on this device.
    func differs(from other: AppData) -> Bool {
        vehicles != other.vehicles || fuel != other.fuel || services != other.services || expenses != other.expenses
            || trips != other.trips || docs != other.docs || deleted != other.deleted
    }
}
