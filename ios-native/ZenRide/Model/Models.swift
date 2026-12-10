import Foundation

// These types mirror the web/Android app's `AppData` JSON exactly (same keys,
// same "yyyy-MM-dd" dates, same millisecond timestamps), so one Google Drive
// backup restores on every platform.

enum VehicleType: String, Codable, CaseIterable, Identifiable, Sendable {
    case motorcycle, scooter, car
    var id: String { rawValue }
    var label: String {
        switch self {
        case .motorcycle: "Motorcycle"
        case .scooter: "Scooter"
        case .car: "Car"
        }
    }
    var symbol: String {
        switch self {
        case .motorcycle: "motorcycle"
        case .scooter: "scooter"
        case .car: "car.side"
        }
    }
    var defaultOilKm: Double { self == .car ? 5000 : 2000 }
    var defaultOilMonths: Int { self == .car ? 6 : 3 }
}

struct Vehicle: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var name: String
    var type: VehicleType
    var make: String?
    var model: String?
    var year: Int?
    var plate: String?
    var tankCapacity: Double?
    var startOdometer: Double
    var oilIntervalDistance: Double
    var oilIntervalMonths: Int
    /// Cover photo as a "data:image/jpeg;base64,…" URL (same as the web app).
    var cover: String?
    var createdAt: Double

    var subtitle: String {
        [[make, model].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " "), plate ?? ""]
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
    }
}

struct FuelLog: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var vehicleId: String
    var date: String
    var odometer: Double
    var volume: Double
    var pricePerUnit: Double
    var total: Double
    var full: Bool
    var station: String?
    var note: String?
    var createdAt: Double
}

enum ServiceKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case engine_oil, oil_filter, air_filter, chain, brakes, tyres, battery, spark_plug, coolant, general, repair, other
    var id: String { rawValue }
    var label: String {
        switch self {
        case .engine_oil: "Engine oil"
        case .oil_filter: "Oil filter"
        case .air_filter: "Air filter"
        case .chain: "Chain & sprocket"
        case .brakes: "Brakes"
        case .tyres: "Tyres"
        case .battery: "Battery"
        case .spark_plug: "Spark plug"
        case .coolant: "Coolant"
        case .general: "General service"
        case .repair: "Repair"
        case .other: "Other"
        }
    }
    var symbol: String {
        switch self {
        case .engine_oil, .coolant: "drop"
        case .battery: "minus.plus.batteryblock"
        case .tyres: "circle.circle"
        default: "wrench.adjustable"
        }
    }
}

struct ServiceLog: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var vehicleId: String
    var date: String
    var odometer: Double
    var kind: ServiceKind
    var title: String?
    var cost: Double
    var nextDueDistance: Double?
    var nextDueDate: String?
    var note: String?
    var createdAt: Double

    var displayTitle: String {
        if let t = title?.trimmingCharacters(in: .whitespaces), !t.isEmpty { return t }
        return kind.label
    }
}

enum DistanceUnit: String, Codable, CaseIterable, Sendable { case km, mi }
enum VolumeUnit: String, Codable, CaseIterable, Sendable { case L, gal }
enum Theme: String, Codable, CaseIterable, Sendable { case system, light, dark }

struct Settings: Codable, Hashable, Sendable {
    var currency: String = "৳"
    var distanceUnit: DistanceUnit = .km
    var volumeUnit: VolumeUnit = .L
    var theme: Theme = .system
    var activeVehicleId: String?
    var autoBackup: Bool = true

    init() {}
    // Tolerant decoding: missing keys keep their defaults.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        currency = (try? c.decode(String.self, forKey: .currency)) ?? "৳"
        distanceUnit = (try? c.decode(DistanceUnit.self, forKey: .distanceUnit)) ?? .km
        volumeUnit = (try? c.decode(VolumeUnit.self, forKey: .volumeUnit)) ?? .L
        theme = (try? c.decode(Theme.self, forKey: .theme)) ?? .system
        activeVehicleId = try? c.decodeIfPresent(String.self, forKey: .activeVehicleId)
        autoBackup = (try? c.decode(Bool.self, forKey: .autoBackup)) ?? true
    }

    var economyUnit: String { "\(distanceUnit.rawValue)/\(volumeUnit.rawValue)" }
}

struct AppData: Codable, Sendable {
    var schema: Int = 1
    var vehicles: [Vehicle] = []
    var fuel: [FuelLog] = []
    var services: [ServiceLog] = []
    var settings = Settings()
    var updatedAt: Double = 0

    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        schema = (try? c.decode(Int.self, forKey: .schema)) ?? 1
        vehicles = try c.decode([Vehicle].self, forKey: .vehicles)
        fuel = try c.decode([FuelLog].self, forKey: .fuel)
        services = (try? c.decode([ServiceLog].self, forKey: .services)) ?? []
        settings = (try? c.decode(Settings.self, forKey: .settings)) ?? Settings()
        updatedAt = (try? c.decode(Double.self, forKey: .updatedAt)) ?? Date.now.timeIntervalSince1970 * 1000
    }
}

func newId() -> String {
    String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(16))
}

func nowMs() -> Double { (Date.now.timeIntervalSince1970 * 1000).rounded() }
