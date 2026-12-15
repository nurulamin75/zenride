import Foundation

// These types mirror the web/Android app's `AppData` JSON exactly (same keys,
// same "yyyy-MM-dd" dates, same millisecond timestamps), so one Google Drive
// backup restores on every platform. Codable drops unknown keys, so every field
// in src/types.ts must be modelled here or a backup from this phone erases it.

/// A record that merges by `updatedAt ?? createdAt`.
protocol Record: Identifiable, Hashable, Sendable {
    var id: String { get }
    var createdAt: Double { get }
    var updatedAt: Double? { get set }
}

extension Record {
    var stamp: Double { updatedAt ?? createdAt }
}

/// Owned by one vehicle (fuel, services, expenses, trips).
protocol VehicleRecord: Record {
    var vehicleId: String { get }
    var date: String { get }
}

enum VehicleType: String, Codable, CaseIterable, Identifiable, Sendable {
    case motorcycle, scooter, car
    var id: String { rawValue }
    var label: String {
        switch self {
        case .motorcycle: L("Motorcycle")
        case .scooter: L("Scooter")
        case .car: L("Car")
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

/// What goes in the tank. CNG is bought by the cubic metre, everything else by volume.
enum FuelType: String, Codable, CaseIterable, Identifiable, Sendable {
    case petrol, octane, diesel, cng, lpg
    var id: String { rawValue }
    var label: String {
        switch self {
        case .petrol: L("Petrol")
        case .octane: L("Octane")
        case .diesel: L("Diesel")
        case .cng: L("CNG")
        case .lpg: L("LPG")
        }
    }
    /// Unit the fuel is bought in.
    func unit(_ s: Settings) -> String { self == .cng ? "m³" : s.volumeUnit.rawValue }
    /// Mileage unit, e.g. km/L or km/m³.
    func economyUnit(_ s: Settings) -> String { "\(s.distanceUnit.rawValue)/\(unit(s))" }
}

extension KeyedDecodingContainer {
    /// A fuel this build doesn't know (from a newer app) reads as nil instead of failing the whole record.
    func decodeIfPresent(_ type: FuelType.Type, forKey key: Key) throws -> FuelType? {
        (try? decodeIfPresent(String.self, forKey: key)).flatMap { $0.flatMap(FuelType.init(rawValue:)) }
    }
}

struct Vehicle: Record, Codable {
    var id: String
    var name: String
    var type: VehicleType
    var make: String?
    var model: String?
    var year: Int?
    var plate: String?
    /// Tank (or CNG cylinder) size, in the main fuel's unit.
    var tankCapacity: Double?
    /// Main fuel. nil on vehicles added before fuel types existed: treated as petrol.
    var fuelType: FuelType?
    /// Second fuel of a dual-fuel vehicle, such as a CNG-converted car that also takes petrol.
    var fuelType2: FuelType?
    var startOdometer: Double
    var oilIntervalDistance: Double
    var oilIntervalMonths: Int
    var createdAt: Double
    var updatedAt: Double?

    var subtitle: String {
        [[make, model].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " "), plate ?? ""]
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
    }

    /// Main fuel; vehicles from before fuel types existed count as petrol.
    var mainFuel: FuelType { fuelType ?? .petrol }
    /// Every fuel the vehicle takes, main first.
    var fuels: [FuelType] {
        if let f2 = fuelType2, f2 != mainFuel { return [mainFuel, f2] }
        return [mainFuel]
    }
}

struct FuelLog: VehicleRecord, Codable {
    var id: String
    var vehicleId: String
    var date: String
    var odometer: Double
    var volume: Double
    var pricePerUnit: Double
    var total: Double
    /// nil = the vehicle's main fuel (logs from before fuel types existed).
    var fuelType: FuelType?
    var full: Bool
    var station: String?
    var note: String?
    /// Receipt or pump photo as a "data:image/jpeg;base64,…" URL.
    var photo: String?
    var createdAt: Double
    var updatedAt: Double?
}

enum ServiceKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case engine_oil, oil_filter, air_filter, chain, brakes, tyres, battery, spark_plug, coolant, general, repair, other
    var id: String { rawValue }
    var label: String {
        switch self {
        case .engine_oil: L("Engine oil")
        case .oil_filter: L("Oil filter")
        case .air_filter: L("Air filter")
        case .chain: L("Chain & sprocket")
        case .brakes: L("Brakes")
        case .tyres: L("Tyres")
        case .battery: L("Battery")
        case .spark_plug: L("Spark plug")
        case .coolant: L("Coolant")
        case .general: L("General service")
        case .repair: L("Repair")
        case .other: L("Other")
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

struct ServiceLog: VehicleRecord, Codable {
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
    var photo: String?
    var createdAt: Double
    var updatedAt: Double?

    var displayTitle: String {
        if let t = title?.trimmingCharacters(in: .whitespaces), !t.isEmpty { return t }
        return kind.label
    }
}

enum ExpenseKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case parking, toll, wash, fine, accessory, insurance, tax, other
    var id: String { rawValue }
    var label: String {
        switch self {
        case .parking: L("Parking")
        case .toll: L("Toll")
        case .wash: L("Wash")
        case .fine: L("Fine")
        case .accessory: L("Accessory")
        case .insurance: L("Insurance")
        case .tax: L("Tax & papers")
        case .other: L("Other")
        }
    }
    var symbol: String {
        switch self {
        case .parking: "p.square"
        case .toll: "road.lanes"
        case .wash: "bubbles.and.sparkles"
        case .fine: "exclamationmark.octagon"
        case .accessory: "bag"
        case .insurance: "checkmark.shield"
        case .tax: "doc.text"
        case .other: "creditcard"
        }
    }
    var hasTitle: Bool { self == .other || self == .accessory }
}

struct ExpenseLog: VehicleRecord, Codable {
    var id: String
    var vehicleId: String
    var date: String
    var kind: ExpenseKind
    var title: String?
    var amount: Double
    var odometer: Double?
    var note: String?
    var photo: String?
    var createdAt: Double
    var updatedAt: Double?

    var displayTitle: String {
        if let t = title?.trimmingCharacters(in: .whitespaces), !t.isEmpty { return t }
        return kind.label
    }
}

enum TripPurpose: String, Codable, CaseIterable, Identifiable, Sendable {
    case work, personal
    var id: String { rawValue }
    var label: String { self == .work ? L("Work") : L("Personal") }
}

struct Trip: VehicleRecord, Codable {
    var id: String
    var vehicleId: String
    var date: String
    var startOdometer: Double
    var endOdometer: Double
    var purpose: TripPurpose
    var note: String?
    /// GPS path: encoded polyline of (lat, lng, seconds since startedAt) triples. See Route.swift.
    var route: String?
    /// Recording start and end, ms since epoch.
    var startedAt: Double?
    var endedAt: Double?
    /// Seconds spent moving.
    var movingTime: Double?
    /// Distance measured by GPS, metres.
    var gpsDistance: Double?
    /// Top speed, m/s.
    var maxSpeed: Double?
    var createdAt: Double
    var updatedAt: Double?

    var distance: Double { max(0, endOdometer - startOdometer) }
    var isGPS: Bool { !(route ?? "").isEmpty }
}

enum DocKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case licence, registration, insurance, tax_token, fitness, other
    var id: String { rawValue }
    var label: String {
        switch self {
        case .licence: L("Driving licence")
        case .registration: L("Registration")
        case .insurance: L("Insurance")
        case .tax_token: L("Tax token")
        case .fitness: L("Fitness certificate")
        case .other: L("Other")
        }
    }
    var symbol: String {
        switch self {
        case .licence: "person.text.rectangle"
        case .registration: "doc.text"
        case .insurance: "checkmark.shield"
        case .tax_token: "seal"
        case .fitness: "checkmark.seal"
        case .other: "doc"
        }
    }
}

/// A paper the rider keeps on file. An attached file lives in Google Drive; only its details are stored here.
struct RideDocument: Record, Codable {
    var id: String
    var kind: DocKind
    /// nil for personal papers such as a driving licence.
    var vehicleId: String?
    var title: String?
    var number: String?
    var expiresOn: String?
    var driveFileId: String?
    var mimeType: String?
    var createdAt: Double
    var updatedAt: Double?

    var displayTitle: String {
        if let t = title?.trimmingCharacters(in: .whitespaces), !t.isEmpty { return t }
        return kind.label
    }
    var isPDF: Bool { mimeType == "application/pdf" }
}

enum DistanceUnit: String, Codable, CaseIterable, Sendable { case km, mi }
enum VolumeUnit: String, Codable, CaseIterable, Sendable { case L, gal }
enum Theme: String, Codable, CaseIterable, Sendable { case system, light, dark }
enum Language: String, Codable, CaseIterable, Sendable { case en, bn }
enum HomeFocus: String, Codable, CaseIterable, Sendable { case odometer, mileage, month, oil }
enum HomeStyle: String, Codable, CaseIterable, Sendable { case plate, lilac, sky, rose, sun, arc, poster, overview, rows, ink }

struct Settings: Codable, Hashable, Sendable {
    var currency: String = "৳"
    var distanceUnit: DistanceUnit = .km
    var volumeUnit: VolumeUnit = .L
    var theme: Theme = .system
    var language: Language = .en
    var activeVehicleId: String?
    var autoBackup: Bool = true
    var notifications: Bool = false
    var homeFocus: HomeFocus = .odometer
    var homeStyle: HomeStyle = .plate

    init() {}
    // Tolerant decoding: missing keys keep their defaults.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        currency = (try? c.decode(String.self, forKey: .currency)) ?? "৳"
        distanceUnit = (try? c.decode(DistanceUnit.self, forKey: .distanceUnit)) ?? .km
        volumeUnit = (try? c.decode(VolumeUnit.self, forKey: .volumeUnit)) ?? .L
        theme = (try? c.decode(Theme.self, forKey: .theme)) ?? .system
        language = (try? c.decode(Language.self, forKey: .language)) ?? .en
        activeVehicleId = try? c.decodeIfPresent(String.self, forKey: .activeVehicleId)
        autoBackup = (try? c.decode(Bool.self, forKey: .autoBackup)) ?? true
        notifications = (try? c.decode(Bool.self, forKey: .notifications)) ?? false
        homeFocus = (try? c.decode(HomeFocus.self, forKey: .homeFocus)) ?? .odometer
        homeStyle = (try? c.decode(HomeStyle.self, forKey: .homeStyle)) ?? .plate
    }

    var economyUnit: String { "\(distanceUnit.rawValue)/\(volumeUnit.rawValue)" }
}

struct AppData: Codable, Sendable {
    var schema: Int = 1
    var vehicles: [Vehicle] = []
    var fuel: [FuelLog] = []
    var services: [ServiceLog] = []
    var expenses: [ExpenseLog] = []
    var trips: [Trip] = []
    var docs: [RideDocument] = []
    /// Deleted record ID → deletion time, so a merge doesn't bring deleted entries back.
    var deleted: [String: Double] = [:]
    var settings = Settings()
    var updatedAt: Double = 0

    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        schema = (try? c.decode(Int.self, forKey: .schema)) ?? 1
        vehicles = try c.decode([Vehicle].self, forKey: .vehicles)
        fuel = try c.decode([FuelLog].self, forKey: .fuel)
        services = (try? c.decode([ServiceLog].self, forKey: .services)) ?? []
        expenses = c.lossy(.expenses)
        trips = c.lossy(.trips)
        docs = c.lossy(.docs)
        deleted = (try? c.decode([String: Double].self, forKey: .deleted)) ?? [:]
        settings = (try? c.decode(Settings.self, forKey: .settings)) ?? Settings()
        updatedAt = (try? c.decode(Double.self, forKey: .updatedAt)) ?? nowMs()
    }
}

private extension KeyedDecodingContainer {
    /// Skips entries that don't decode instead of dropping the whole list.
    func lossy<T: Decodable>(_ key: Key) -> [T] {
        ((try? decode([Lossy<T>].self, forKey: key)) ?? []).compactMap(\.value)
    }
}

private struct Lossy<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}

func newId() -> String {
    String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(16))
}

func nowMs() -> Double { (Date.now.timeIntervalSince1970 * 1000).rounded() }
