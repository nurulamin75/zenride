import Foundation

// Port of src/lib/calc.ts — keep the two in step so every platform shows the same numbers.

struct EconomySegment: Identifiable, Hashable {
    var id: String { endId }
    let endId: String
    let date: String
    let distance: Double
    let volume: Double
    let cost: Double
    let economy: Double
    /// true = between two full tanks; false = estimated from the previous fill.
    let exact: Bool
}

extension AppData {
    func fuel(for vehicleId: String) -> [FuelLog] {
        fuel.filter { $0.vehicleId == vehicleId }.sorted(by: Self.byOdo)
    }

    func services(for vehicleId: String) -> [ServiceLog] {
        services.filter { $0.vehicleId == vehicleId }.sorted { ($0.odometer, $0.date, $0.createdAt) < ($1.odometer, $1.date, $1.createdAt) }
    }

    static func byOdo(_ a: FuelLog, _ b: FuelLog) -> Bool {
        (a.odometer, a.date, a.createdAt) < (b.odometer, b.date, b.createdAt)
    }

    func currentOdometer(_ v: Vehicle) -> Double {
        var m = v.startOdometer
        for f in fuel where f.vehicleId == v.id { m = max(m, f.odometer) }
        for s in services where s.vehicleId == v.id { m = max(m, s.odometer) }
        return m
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
                out.append(.init(endId: cur.id, date: cur.date, distance: d, volume: vol, cost: cost, economy: d / vol, exact: true))
            }
        } else if prev.volume > 0 {
            let d = cur.odometer - prev.odometer
            out.append(.init(endId: cur.id, date: cur.date, distance: d, volume: prev.volume, cost: prev.total, economy: d / prev.volume, exact: false))
        }
        if cur.full {
            lastFull = i
            segAtLastFull = out.count
        }
    }
    return out
}

struct VehicleStats {
    var odometer: Double
    var avgEconomy: Double?
    var lastEconomy: Double?
    var bestEconomy: Double?
    var estimated: Bool
    var costPerDistance: Double?
    var fuelSpend: Double
    var serviceSpend: Double
    var totalVolume: Double
    var fills: Int
    var segments: [EconomySegment]
    var avgPrice: Double?
}

extension AppData {
    func stats(_ v: Vehicle) -> VehicleStats {
        let f = fuel(for: v.id)
        let segs = economySegments(f)
        let dist = segs.reduce(0) { $0 + $1.distance }
        let vol = segs.reduce(0) { $0 + $1.volume }
        let cost = segs.reduce(0) { $0 + $1.cost }
        let spend = f.reduce(0) { $0 + $1.total }
        let litres = f.reduce(0) { $0 + $1.volume }
        return VehicleStats(
            odometer: currentOdometer(v),
            avgEconomy: vol > 0 ? dist / vol : nil,
            lastEconomy: segs.last?.economy,
            bestEconomy: segs.map(\.economy).max(),
            estimated: segs.contains { !$0.exact },
            costPerDistance: dist > 0 ? cost / dist : nil,
            fuelSpend: spend,
            serviceSpend: services(for: v.id).reduce(0) { $0 + $1.cost },
            totalVolume: litres,
            fills: f.count,
            segments: segs,
            avgPrice: litres > 0 ? spend / litres : nil
        )
    }
}

// MARK: - Reminders

enum DueState { case ok, soon, due, unknown }

struct Reminder: Identifiable {
    var id: ServiceKind { kind }
    let kind: ServiceKind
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
            return Reminder(kind: .engine_oil, last: nil, dueDistance: nil, dueDate: nil, remainingDistance: nil, remainingDays: nil, progress: 0, state: .unknown)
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
        return Reminder(kind: kind, last: last, dueDistance: dueD, dueDate: dueT, remainingDistance: remD, remainingDays: remT, progress: progress, state: state)
    }
}

// MARK: - Monthly spend

struct MonthBucket: Identifiable {
    var id: String { key }
    let key: String // yyyy-MM
    var fuel: Double = 0
    var service: Double = 0
    var date: Date { Day.date(key + "-01") }
    var total: Double { fuel + service }
}

extension AppData {
    func monthlySpend(_ vehicleId: String, months: Int) -> [MonthBucket] {
        let cal = Calendar.current
        let start = cal.date(from: cal.dateComponents([.year, .month], from: .now))!
        var buckets: [MonthBucket] = (0..<months).reversed().map { i in
            MonthBucket(key: String(Day.string(cal.date(byAdding: .month, value: -i, to: start)!).prefix(7)))
        }
        let idx = Dictionary(uniqueKeysWithValues: buckets.enumerated().map { ($1.key, $0) })
        for f in fuel where f.vehicleId == vehicleId { if let i = idx[String(f.date.prefix(7))] { buckets[i].fuel += f.total } }
        for s in services where s.vehicleId == vehicleId { if let i = idx[String(s.date.prefix(7))] { buckets[i].service += s.cost } }
        return buckets
    }
}
