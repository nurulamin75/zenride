#if DEBUG
import Foundation

/// Debug-only sample data: launch with `-demo` (used for simulator screenshots).
enum Demo {
    static func data() -> AppData {
        var d = AppData()
        let vid = "demo1"
        d.vehicles = [
            Vehicle(id: vid, name: "Suzuki", type: .scooter, make: "Suzuki", model: "Access 125", year: 2023, plate: nil, tankCapacity: 5,
                    startOdometer: 7200, oilIntervalDistance: 2000, oilIntervalMonths: 3, cover: nil, createdAt: 1),
            Vehicle(id: "demo2", name: "Family car", type: .car, make: "Toyota", model: "Axio", year: 2018, plate: nil, tankCapacity: nil,
                    startOdometer: 64000, oilIntervalDistance: 5000, oilIntervalMonths: 6, cover: nil, createdAt: 2),
        ]
        let iso = { (ago: Int) in Day.string(Calendar.current.date(byAdding: .day, value: -ago, to: .now)!) }
        // Partial fills of 3.5–4.5 L in a 5 L tank, never full — mileage still works.
        let fills: [(Int, Double, Double)] = [(150, 7210, 4), (134, 7390, 4.5), (118, 7592, 3.5), (101, 7750, 4), (86, 7930, 4.5), (70, 8132, 4),
                                              (55, 8310, 3.8), (40, 8481, 4.2), (24, 8670, 4), (9, 8850, 4.4)]
        d.fuel = fills.enumerated().map { i, f in
            FuelLog(id: "f\(i)", vehicleId: vid, date: iso(f.0), odometer: f.1, volume: f.2, pricePerUnit: 125, total: (f.2 * 125).rounded(),
                    full: false, station: i % 2 == 0 ? "Padma Oil, Mirpur" : nil, note: nil, createdAt: Double(i))
        }
        d.services = [
            ServiceLog(id: "s1", vehicleId: vid, date: iso(60), odometer: 8200, kind: .engine_oil, title: nil, cost: 650, nextDueDistance: nil, nextDueDate: nil, note: "Motul 10W-40", createdAt: 1),
            ServiceLog(id: "s2", vehicleId: vid, date: iso(30), odometer: 8500, kind: .brakes, title: nil, cost: 300, nextDueDistance: 10500, nextDueDate: nil, note: nil, createdAt: 2),
        ]
        d.expenses = [
            ExpenseLog(id: "x1", vehicleId: vid, date: iso(20), kind: .parking, title: nil, amount: 60, odometer: nil, note: "Bashundhara City", createdAt: 1),
            ExpenseLog(id: "x2", vehicleId: vid, date: iso(5), kind: .wash, title: nil, amount: 150, odometer: 8880, note: nil, createdAt: 2),
        ]
        d.trips = [
            Trip(id: "t1", vehicleId: vid, date: iso(3), startOdometer: 8880, endOdometer: 8942, purpose: .work, note: "Client visit, Uttara", createdAt: 1),
        ]
        d.docs = [
            RideDocument(id: "d1", kind: .licence, vehicleId: nil, title: nil, number: "DK0123456", expiresOn: Day.string(Calendar.current.date(byAdding: .year, value: 3, to: .now)!), createdAt: 1),
            RideDocument(id: "d2", kind: .tax_token, vehicleId: vid, title: nil, number: nil, expiresOn: iso(-12), createdAt: 2),
        ]
        d.settings.activeVehicleId = vid
        d.updatedAt = 1
        return d
    }
}
#endif
