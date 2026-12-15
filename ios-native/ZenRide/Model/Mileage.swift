import Foundation

// Port of src/lib/calc.ts — keep the two in step so every platform shows the same numbers.

struct EconomySegment: Identifiable, Hashable {
    var id: String { endId }
    /// The fill whose fuel was burned over this stretch.
    let startId: String
    let endId: String
    let date: String
    let distance: Double
    let volume: Double
    let cost: Double
    let economy: Double
    /// true = between two full tanks; false = estimated from the previous fill.
    let exact: Bool
}

struct Reading {
    let id: String
    let date: String
    let odometer: Double
}

enum OdoIssue {
    case below(prev: Double), above(next: Double), jump(distance: Double, days: Int)
}

extension FuelLog {
    /// The fuel this fill-up was. Untyped (older) fill-ups follow the vehicle's main fuel.
    func fuel(_ v: Vehicle?) -> FuelType { fuelType ?? v?.mainFuel ?? .petrol }
}

extension AppData {
    /// A vehicle's fill-ups in odometer order. With `fuel`, only that fuel's: mileage, prices and
    /// volumes only compare within one fuel (a CNG car's m³ and its petrol litres don't add up).
    func fuel(for vehicleId: String, fuel type: FuelType? = nil) -> [FuelLog] {
        let v = vehicles.first { $0.id == vehicleId }
        return fuel.filter { $0.vehicleId == vehicleId && (type == nil || $0.fuel(v) == type) }.sorted(by: Self.byOdo)
    }

    /// Mileage stretches of every fuel the vehicle takes, keyed by the fill that closes them.
    func economyById(_ v: Vehicle) -> [String: Double] {
        var out: [String: Double] = [:]
        for f in v.fuels { for seg in economySegments(fuel(for: v.id, fuel: f)) { out[seg.endId] = seg.economy } }
        return out
    }

    /// Last price paid for a fuel on this vehicle, to prefill the next fill-up.
    func lastPrice(_ vehicleId: String, fuel type: FuelType) -> Double? { priceTrend(vehicleId, fuel: type).last?.value }

    func services(for vehicleId: String) -> [ServiceLog] {
        services.filter { $0.vehicleId == vehicleId }.sorted { ($0.odometer, $0.date, $0.createdAt) < ($1.odometer, $1.date, $1.createdAt) }
    }

    func expenses(for vehicleId: String) -> [ExpenseLog] { expenses.filter { $0.vehicleId == vehicleId } }
    func trips(for vehicleId: String) -> [Trip] { trips.filter { $0.vehicleId == vehicleId } }

    static func byOdo(_ a: FuelLog, _ b: FuelLog) -> Bool {
        (a.odometer, a.date, a.createdAt) < (b.odometer, b.date, b.createdAt)
    }

    /// Every dated odometer reading for a vehicle, oldest first.
    func readings(for vehicleId: String) -> [Reading] {
        var out: [Reading] = []
        func add(_ id: String, _ date: String, _ odo: Double?) { if let odo, odo > 0 { out.append(Reading(id: id, date: date, odometer: odo)) } }
        for f in fuel where f.vehicleId == vehicleId { add(f.id, f.date, f.odometer) }
        for s in services where s.vehicleId == vehicleId { add(s.id, s.date, s.odometer) }
        for x in expenses where x.vehicleId == vehicleId { add(x.id, x.date, x.odometer) }
        for t in trips where t.vehicleId == vehicleId { add(t.id, t.date, t.endOdometer) }
        return out.sorted { ($0.date, $0.odometer) < ($1.date, $1.odometer) }
    }

    func currentOdometer(_ v: Vehicle) -> Double {
        readings(for: v.id).reduce(v.startOdometer) { max($0, $1.odometer) }
    }

    /// Typical distance per day over the last ~90 days of readings, or nil with too little history.
    func dailyDistance(_ vehicleId: String) -> Double? {
        let all = readings(for: vehicleId)
        guard let last = all.last else { return nil }
        let recent = all.filter { Day.daysBetween($0.date, last.date) <= 90 }
        guard let first = recent.count > 1 ? recent.first : (all.count > 1 ? all[all.count - 2] : nil) else { return nil }
        let days = Day.daysBetween(first.date, last.date)
        let dist = last.odometer - first.odometer
        return days >= 7 && dist > 0 ? dist / Double(days) : nil
    }

    /// Best guess of today's odometer, from the last reading plus the usual daily distance.
    func estimatedOdometer(_ v: Vehicle) -> Double? {
        guard let last = readings(for: v.id).last, let perDay = dailyDistance(v.id) else { return nil }
        let days = Day.daysBetween(last.date, Day.today)
        return days > 0 ? (last.odometer + perDay * Double(days)).rounded() : nil
    }

    /// Flags a reading that goes backwards against its neighbours by date, or jumps implausibly far.
    func checkOdometer(_ vehicleId: String, odometer: Double, date: String, excluding excludeId: String? = nil) -> OdoIssue? {
        guard odometer > 0 else { return nil }
        let all = readings(for: vehicleId).filter { $0.id != excludeId }
        let prev = all.last { $0.date <= date }
        let next = all.first { $0.date > date }
        if let prev, odometer < prev.odometer { return .below(prev: prev.odometer) }
        if let next, odometer > next.odometer { return .above(next: next.odometer) }
        if let prev {
            let days = max(1, Day.daysBetween(prev.date, date))
            let distance = odometer - prev.odometer
            if distance > 1000 && distance / Double(days) > 800 { return .jump(distance: distance, days: days) }
        }
        return nil
    }
}

/// Mileage that works whatever the rider puts in the tank.
/// Fill-to-fill: litres added at one fill ≈ litres burned before the next, so each
/// pair gives distance ÷ previous fill's volume; over several fills, total distance ÷
/// total fuel is accurate. Full-to-full stretches are measured exactly and replace the
/// estimates they cover.
func economySegments(_ fuel: [FuelLog]) -> [EconomySegment] {
    var out: [EconomySegment] = []
    var lastFull = fuel.first?.full == true ? 0 : -1
    var segAtLastFull = 0
    guard fuel.count > 1 else { return out }
    for i in 1..<fuel.count {
        let prev = fuel[i - 1], cur = fuel[i]
        if cur.odometer <= prev.odometer { continue }
        if cur.full, lastFull >= 0, cur.odometer > fuel[lastFull].odometer {
            let span = fuel[(lastFull + 1)...i]
            let vol = span.reduce(0) { $0 + $1.volume }
            let cost = span.reduce(0) { $0 + $1.total }
            if vol > 0 {
                out.removeSubrange(segAtLastFull...)
                let d = cur.odometer - fuel[lastFull].odometer
                out.append(.init(startId: fuel[lastFull].id, endId: cur.id, date: cur.date, distance: d, volume: vol, cost: cost, economy: d / vol, exact: true))
            }
        } else if prev.volume > 0 {
            let d = cur.odometer - prev.odometer
            out.append(.init(startId: prev.id, endId: cur.id, date: cur.date, distance: d, volume: prev.volume, cost: prev.total, economy: d / prev.volume, exact: false))
        }
        if cur.full {
            lastFull = i
            segAtLastFull = out.count
        }
    }
    return out
}

struct VehicleStats {
    /// The fuel the mileage, volume and price figures are for (the main fuel).
    var fuelType: FuelType
    var odometer: Double
    var avgEconomy: Double?
    var lastEconomy: Double?
    var bestEconomy: Double?
    var estimated: Bool
    var costPerDistance: Double?
    /// Fuel, service and other expenses over the distance driven since the vehicle was added.
    var totalCostPerDistance: Double?
    var fuelSpend: Double
    var serviceSpend: Double
    var expenseSpend: Double
    /// Volume of the main fuel only.
    var totalVolume: Double
    var fills: Int
    var segments: [EconomySegment]
    var avgPrice: Double?
    var lastPrice: Double?
    /// Distance on one full tank at the average mileage.
    var range: Double?
}

extension AppData {
    func stats(_ v: Vehicle) -> VehicleStats {
        // Mileage, volume and prices on the main fuel; spend counts every fill-up.
        let all = fuel(for: v.id)
        let f = fuel(for: v.id, fuel: v.mainFuel)
        let odometer = currentOdometer(v)
        let segs = economySegments(f)
        let dist = segs.reduce(0) { $0 + $1.distance }
        let vol = segs.reduce(0) { $0 + $1.volume }
        let cost = segs.reduce(0) { $0 + $1.cost }
        let spend = all.reduce(0) { $0 + $1.total }
        let mainSpend = f.reduce(0) { $0 + $1.total }
        let litres = f.reduce(0) { $0 + $1.volume }
        let serviceSpend = services(for: v.id).reduce(0) { $0 + $1.cost }
        let expenseSpend = expenses(for: v.id).reduce(0) { $0 + $1.amount }
        let driven = odometer - v.startOdometer
        let avg = vol > 0 ? dist / vol : nil
        return VehicleStats(
            fuelType: v.mainFuel,
            odometer: odometer,
            avgEconomy: avg,
            lastEconomy: segs.last?.economy,
            bestEconomy: segs.map(\.economy).max(),
            estimated: segs.contains { !$0.exact },
            costPerDistance: dist > 0 ? cost / dist : nil,
            totalCostPerDistance: driven > 0 && dist > 0 ? (spend + serviceSpend + expenseSpend) / driven : nil,
            fuelSpend: spend,
            serviceSpend: serviceSpend,
            expenseSpend: expenseSpend,
            totalVolume: litres,
            fills: all.count,
            segments: segs,
            avgPrice: litres > 0 ? mainSpend / litres : nil,
            lastPrice: f.sorted { ($0.date, $0.createdAt) < ($1.date, $1.createdAt) }.last?.pricePerUnit,
            range: avg.flatMap { a in v.tankCapacity.flatMap { $0 > 0 ? a * $0 : nil } }
        )
    }
}

// MARK: - Reminders

enum DueState { case ok, soon, due, unknown }

struct Reminder: Identifiable {
    var id: ServiceKind { kind }
    let kind: ServiceKind
    let vehicleId: String
    let last: ServiceLog?
    let dueDistance: Double?
    let dueDate: String?
    let remainingDistance: Double?
    let remainingDays: Int?
    let progress: Double
    let state: DueState
}

extension AppData {
    func oilReminder(_ v: Vehicle) -> Reminder {
        let odo = currentOdometer(v)
        guard let last = services(for: v.id).filter({ $0.kind == .engine_oil }).last else {
            return Reminder(kind: .engine_oil, vehicleId: v.id, last: nil, dueDistance: nil, dueDate: nil, remainingDistance: nil, remainingDays: nil, progress: 0, state: .unknown)
        }
        let dueD = last.nextDueDistance ?? (v.oilIntervalDistance > 0 ? last.odometer + v.oilIntervalDistance : nil)
        let dueT = last.nextDueDate ?? (v.oilIntervalMonths > 0 ? Day.addMonths(last.date, v.oilIntervalMonths) : nil)
        return Self.build(.engine_oil, last, odo, dueD, dueT)
    }

    func otherReminders(_ v: Vehicle) -> [Reminder] {
        let odo = currentOdometer(v)
        var latest: [ServiceKind: ServiceLog] = [:]
        for s in services(for: v.id) where s.kind != .engine_oil { latest[s.kind] = s }
        return latest.values
            .filter { $0.nextDueDistance != nil || $0.nextDueDate != nil }
            .sorted { $0.date < $1.date }
            .map { Self.build($0.kind, $0, odo, $0.nextDueDistance, $0.nextDueDate) }
    }

    static func build(_ kind: ServiceKind, _ last: ServiceLog, _ odo: Double, _ dueD: Double?, _ dueT: String?) -> Reminder {
        let remD = dueD.map { $0 - odo }
        let remT = dueT.map { Day.daysBetween(Day.today, $0) }
        var pD = 0.0, pT = 0.0
        if let dueD, dueD > last.odometer { pD = (odo - last.odometer) / (dueD - last.odometer) }
        if let dueT {
            let span = Day.daysBetween(last.date, dueT)
            if span > 0 { pT = Double(Day.daysBetween(last.date, Day.today)) / Double(span) }
        }
        let progress = min(1, max(0, max(pD, pT)))
        var state = DueState.ok
        if (remD.map { $0 <= 0 } ?? false) || (remT.map { $0 <= 0 } ?? false) { state = .due }
        else if progress >= 0.85 { state = .soon }
        return Reminder(kind: kind, vehicleId: last.vehicleId, last: last, dueDistance: dueD, dueDate: dueT, remainingDistance: remD, remainingDays: remT, progress: progress, state: state)
    }

    /// When a distance-based reminder will likely fall due, from the usual daily distance.
    func estimatedDueDate(_ r: Reminder) -> String? {
        guard let left = r.remainingDistance, let perDay = dailyDistance(r.vehicleId) else { return nil }
        return Day.addDays(Day.today, max(0, Int((left / perDay).rounded())))
    }
}

// MARK: - Monthly spend

struct MonthBucket: Identifiable {
    var id: String { key }
    let key: String // yyyy-MM
    var fuel: Double = 0
    var service: Double = 0
    var expense: Double = 0
    var date: Date { Day.date(key + "-01") }
    var total: Double { fuel + service + expense }
}

extension AppData {
    /// Spend per month, oldest first; `vehicleId` nil sums every vehicle.
    func monthlySpend(_ vehicleId: String?, months: Int) -> [MonthBucket] {
        let cal = Calendar.current
        let start = cal.date(from: cal.dateComponents([.year, .month], from: .now))!
        var buckets: [MonthBucket] = (0..<months).reversed().map { i in
            MonthBucket(key: String(Day.string(cal.date(byAdding: .month, value: -i, to: start)!).prefix(7)))
        }
        let idx = Dictionary(uniqueKeysWithValues: buckets.enumerated().map { ($1.key, $0) })
        func bucket(_ x: some VehicleRecord) -> Int? {
            guard vehicleId == nil || vehicleId == x.vehicleId else { return nil }
            return idx[String(x.date.prefix(7))]
        }
        for f in fuel { if let i = bucket(f) { buckets[i].fuel += f.total } }
        for s in services { if let i = bucket(s) { buckets[i].service += s.cost } }
        for x in expenses { if let i = bucket(x) { buckets[i].expense += x.amount } }
        return buckets
    }
}
