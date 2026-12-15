import Foundation

// Port of the insight helpers in src/lib/calc.ts.

/// Latest mileage well below the usual: worth checking tyres, chain or air filter. Returns the drop as 0…1.
func mileageDrop(_ segments: [EconomySegment]) -> Double? {
    guard segments.count >= 4, let last = segments.last else { return nil }
    let before = segments.suffix(7).dropLast()
    let avg = before.reduce(0) { $0 + $1.distance } / before.reduce(0) { $0 + $1.volume }
    let drop = 1 - last.economy / avg
    return drop >= 0.15 ? drop : nil
}

/// This month's spend so far, run forward to the end of the month at the same daily rate.
func monthProjection(_ spentSoFar: Double, now: Date = .now) -> Double? {
    let cal = Calendar.current
    let day = cal.component(.day, from: now)
    let days = cal.range(of: .day, in: .month, for: now)?.count ?? 30
    return day >= 5 && spentSoFar > 0 ? spentSoFar / Double(day) * Double(days) : nil
}

struct StationStat: Identifiable {
    var id: String { name.lowercased() }
    let name: String
    let fills: Int
    let avgPrice: Double
    /// Mileage on the fuel bought here, when it can be told apart.
    let economy: Double?
}

struct PricePoint: Identifiable {
    let id: String
    let date: String
    let value: Double
}

struct YearSummary {
    let year: Int
    let distance: Double
    let fuel: Double
    let service: Double
    let expense: Double
    let fills: Int
    let volume: Double
    let bestMonth: String?
    let economy: Double?
    var total: Double { fuel + service + expense }
}

struct DocReminder: Identifiable {
    var id: String { doc.id }
    let doc: RideDocument
    let remainingDays: Int
    let state: DueState
}

extension AppData {
    private func byDate(_ vehicleId: String) -> [FuelLog] {
        fuel.filter { $0.vehicleId == vehicleId }.sorted { ($0.date, $0.createdAt) < ($1.date, $1.createdAt) }
    }

    private func mainFuel(_ vehicleId: String) -> FuelType { vehicles.first { $0.id == vehicleId }?.mainFuel ?? .petrol }

    func stationStats(_ vehicleId: String, fuel type: FuelType? = nil) -> [StationStat] {
        struct Group { var label: String; var fills = 0; var spend = 0.0; var volume = 0.0; var dist = 0.0; var segVol = 0.0 }
        let f = fuel(for: vehicleId, fuel: type ?? mainFuel(vehicleId))
        let stationOf = Dictionary(uniqueKeysWithValues: f.map { ($0.id, $0.station?.trimmingCharacters(in: .whitespaces) ?? "") })
        var order: [String] = []
        var groups: [String: Group] = [:]
        func key(_ name: String) -> String {
            let k = name.lowercased()
            if groups[k] == nil { groups[k] = Group(label: name); order.append(k) }
            return k
        }
        for x in f {
            guard let name = stationOf[x.id], !name.isEmpty else { continue }
            let k = key(name)
            groups[k]!.fills += 1
            groups[k]!.spend += x.total
            groups[k]!.volume += x.volume
        }
        for s in economySegments(f) {
            guard let name = stationOf[s.startId], !name.isEmpty else { continue }
            let k = key(name)
            groups[k]!.dist += s.distance
            groups[k]!.segVol += s.volume
        }
        return order.compactMap { groups[$0] }
            .filter { $0.fills > 0 && $0.volume > 0 }
            .map { StationStat(name: $0.label, fills: $0.fills, avgPrice: $0.spend / $0.volume, economy: $0.segVol > 0 ? $0.dist / $0.segVol : nil) }
            .sorted { $0.fills > $1.fills }
    }

    func lastStation(_ vehicleId: String, fuel type: FuelType? = nil) -> String? {
        let logs = type == nil ? byDate(vehicleId) : fuel(for: vehicleId, fuel: type).sorted { ($0.date, $0.createdAt) < ($1.date, $1.createdAt) }
        return logs.last { !($0.station ?? "").trimmingCharacters(in: .whitespaces).isEmpty }?.station
    }

    func priceTrend(_ vehicleId: String, fuel type: FuelType? = nil) -> [PricePoint] {
        fuel(for: vehicleId, fuel: type ?? mainFuel(vehicleId))
            .filter { $0.pricePerUnit > 0 }
            .sorted { ($0.date, $0.createdAt) < ($1.date, $1.createdAt) }
            .map { PricePoint(id: $0.id, date: $0.date, value: $0.pricePerUnit) }
    }

    /// Distance ridden in a period given as `yyyy` or `yyyy-MM`.
    func distance(_ v: Vehicle, in period: String) -> Double {
        let all = readings(for: v.id)
        let before = all.last { $0.date < period }?.odometer ?? v.startOdometer
        let end = all.filter { $0.date.hasPrefix(period) }.reduce(before) { max($0, $1.odometer) }
        return max(0, end - before)
    }

    func yearSummary(_ v: Vehicle, year: Int = Calendar.current.component(.year, from: .now)) -> YearSummary {
        let prefix = "\(year)-"
        let inYear = { (date: String) in date.hasPrefix(prefix) }
        let f = fuel.filter { $0.vehicleId == v.id && inYear($0.date) }
        let main = f.filter { $0.fuel(v) == v.mainFuel }
        let segs = economySegments(fuel(for: v.id, fuel: v.mainFuel)).filter { inYear($0.date) }
        let segVol = segs.reduce(0) { $0 + $1.volume }
        var byMonth: [String: (dist: Double, vol: Double)] = [:]
        for s in segs {
            let m = byMonth[String(s.date.prefix(7)), default: (0, 0)]
            byMonth[String(s.date.prefix(7))] = (m.dist + s.distance, m.vol + s.volume)
        }
        let best = byMonth.map { (key: $0.key, economy: $0.value.dist / $0.value.vol) }.max { $0.economy < $1.economy }
        return YearSummary(
            year: year,
            distance: distance(v, in: String(year)),
            fuel: f.reduce(0) { $0 + $1.total },
            service: services.filter { $0.vehicleId == v.id && inYear($0.date) }.reduce(0) { $0 + $1.cost },
            expense: expenses.filter { $0.vehicleId == v.id && inYear($0.date) }.reduce(0) { $0 + $1.amount },
            fills: f.count,
            volume: main.reduce(0) { $0 + $1.volume },
            bestMonth: best?.key,
            economy: segVol > 0 ? segs.reduce(0) { $0 + $1.distance } / segVol : nil
        )
    }

    /// Papers that expire within 30 days, or already have.
    func docReminders(_ vehicleId: String? = nil) -> [DocReminder] {
        docs.compactMap { doc in
            guard let exp = doc.expiresOn, doc.vehicleId == nil || vehicleId == nil || doc.vehicleId == vehicleId else { return nil }
            let days = Day.daysBetween(Day.today, exp)
            let state: DueState = days <= 0 ? .due : days <= 30 ? .soon : .ok
            return state == .ok ? nil : DocReminder(doc: doc, remainingDays: days, state: state)
        }
        .sorted { $0.remainingDays < $1.remainingDays }
    }
}
