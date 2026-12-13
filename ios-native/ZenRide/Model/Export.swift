import CoreTransferable
import Foundation
import UniformTypeIdentifiers

/// A file handed to the share sheet (CSV export, shared vehicle).
struct ExportFile: Transferable, Sendable {
    let name: String
    let type: UTType
    let data: Data

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .commaSeparatedText) { try $0.write() }
            .exportingCondition { $0.type == .commaSeparatedText }
        FileRepresentation(exportedContentType: .json) { try $0.write() }
            .exportingCondition { $0.type == .json }
    }

    private func write() throws -> SentTransferredFile {
        let url = URL.temporaryDirectory.appending(path: name)
        try data.write(to: url, options: .atomic)
        return SentTransferredFile(url)
    }
}

extension AppData {
    static let csvColumns = ["type", "date", "vehicle", "odometer", "amount", "volume", "price_per_unit", "full", "station", "category",
                             "title", "start_odometer", "end_odometer", "purpose", "note"]

    /// Every entry in one sheet. RFC 4180 quoting, with a UTF-8 BOM so Excel shows Bangla.
    func csv() -> Data {
        let names = Dictionary(uniqueKeysWithValues: vehicles.map { ($0.id, $0.name) })
        let n = { (v: Double?) in v.map { Num.plain($0, 3) } ?? "" }
        var rows: [(date: String, cells: [String: String])] = []
        for f in fuel {
            rows.append((f.date, ["type": "fuel", "vehicle": names[f.vehicleId] ?? "", "odometer": n(f.odometer), "amount": n(f.total), "volume": n(f.volume),
                                  "price_per_unit": n(f.pricePerUnit), "full": f.full ? "yes" : "no", "station": f.station ?? "", "note": f.note ?? ""]))
        }
        for s in services {
            rows.append((s.date, ["type": "service", "vehicle": names[s.vehicleId] ?? "", "odometer": n(s.odometer), "amount": n(s.cost),
                                  "category": s.kind.rawValue, "title": s.title ?? "", "note": s.note ?? ""]))
        }
        for x in expenses {
            rows.append((x.date, ["type": "expense", "vehicle": names[x.vehicleId] ?? "", "odometer": n(x.odometer), "amount": n(x.amount),
                                  "category": x.kind.rawValue, "title": x.title ?? "", "note": x.note ?? ""]))
        }
        for t in trips {
            rows.append((t.date, ["type": "trip", "vehicle": names[t.vehicleId] ?? "", "odometer": n(t.endOdometer), "start_odometer": n(t.startOdometer),
                                  "end_odometer": n(t.endOdometer), "purpose": t.purpose.rawValue, "note": t.note ?? ""]))
        }
        let lines = [Self.csvColumns.joined(separator: ",")] + rows.sorted { $0.date < $1.date }.map { row in
            Self.csvColumns.map { col in col == "date" ? row.date : Self.quote(row.cells[col] ?? "") }.joined(separator: ",")
        }
        return Data(("\u{FEFF}" + lines.joined(separator: "\r\n") + "\r\n").utf8)
    }

    private static func quote(_ s: String) -> String {
        s.contains(where: { $0 == "," || $0 == "\"" || $0 == "\n" || $0 == "\r" }) ? "\"\(s.replacingOccurrences(of: "\"", with: "\"\""))\"" : s
    }

    /// One vehicle and its whole log, for a second rider. Importing it merges it in.
    func sharing(_ v: Vehicle) -> AppData {
        var out = self
        out.vehicles = [v]
        out.fuel = fuel.filter { $0.vehicleId == v.id }
        out.services = services.filter { $0.vehicleId == v.id }
        out.expenses = expenses.filter { $0.vehicleId == v.id }
        out.trips = trips.filter { $0.vehicleId == v.id }
        // Attached files live in the sender's Drive, which the other rider can't open.
        out.docs = []
        out.settings.activeVehicleId = v.id
        return out
    }

    static func shareFileName(_ v: Vehicle) -> String {
        let slug = v.name.lowercased().replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return "zenride-\(slug.isEmpty ? "vehicle" : slug)-\(Day.today).json"
    }
}
