import SwiftUI

struct ServiceFormView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let existing: ServiceLog?
    let kind: ServiceKind

    @State private var vehicleId = ""
    @State private var k: ServiceKind = .engine_oil
    @State private var title = ""
    @State private var date = Date.now
    @State private var odo = ""
    @State private var cost = ""
    @State private var nextOdo = ""
    @State private var useNextDate = false
    @State private var nextDate = Date.now
    @State private var note = ""
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var saved = 0

    var body: some View {
        let s = store.settings
        let vehicle = store.data.vehicles.first { $0.id == vehicleId }
        let isOil = k == .engine_oil
        let nOdo = Num.parse(odo)
        let suggestOdo = isOil ? vehicle.flatMap { v in nOdo.map { $0 + v.oilIntervalDistance } } : nil
        let suggestDate = isOil ? vehicle.flatMap { v in v.oilIntervalMonths > 0 ? Day.addMonths(Day.string(date), v.oilIntervalMonths) : nil } : nil

        NavigationStack {
            Form {
                if store.data.vehicles.count > 1 && existing == nil {
                    Picker("Vehicle", selection: $vehicleId) { ForEach(store.data.vehicles) { Text($0.name).tag($0.id) } }
                }
                Section {
                    Picker("Service", selection: $k) {
                        ForEach(ServiceKind.allCases) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                    if [.other, .repair, .general].contains(k) { TextField("Title (optional)", text: $title) }
                    NumberField(title: "Odometer", text: $odo, unit: s.distanceUnit.rawValue,
                                prompt: vehicle.map { Num.n(store.data.currentOdometer($0)).replacingOccurrences(of: ",", with: "") } ?? "0")
                    NumberField(title: "Cost", text: $cost, unit: s.currency.trimmingCharacters(in: .whitespaces))
                    DatePicker("Date", selection: $date, in: ...Date.now, displayedComponents: .date)
                } footer: {
                    if tried && nOdo == nil { Text("Enter the odometer reading.").foregroundStyle(.red) }
                }

                Section {
                    NumberField(title: "At odometer", text: $nextOdo, unit: s.distanceUnit.rawValue, prompt: suggestOdo.map { Num.n($0).replacingOccurrences(of: ",", with: "") } ?? "—")
                    Toggle("Remind by date", isOn: $useNextDate)
                    if useNextDate { DatePicker("Due on", selection: $nextDate, in: date..., displayedComponents: .date) }
                } header: {
                    Text(isOil ? "Next oil change" : "Remind me next time")
                } footer: {
                    if isOil, let v = vehicle {
                        Text("Leave empty to use this vehicle's interval: every \(Num.n(v.oilIntervalDistance)) \(s.distanceUnit.rawValue)\(v.oilIntervalMonths > 0 ? " or \(v.oilIntervalMonths) months" : "")\(suggestDate.map { " (\(Day.short($0)))" } ?? ""), whichever comes first.")
                    }
                }

                Section { TextField(isOil ? "Brand and grade, e.g. 10W-40" : "Note (optional)", text: $note, axis: .vertical).lineLimit(2...5) }

                if existing != nil { Section { Button("Delete service", role: .destructive) { confirmDelete = true } } }
            }
            .navigationTitle(existing == nil ? "New service" : "Edit service")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", systemImage: "checkmark") {
                        tried = true
                        guard let v = vehicle, let nOdo else { return }
                        let n = Num.parse(nextOdo)
                        store.save(ServiceLog(id: existing?.id ?? newId(), vehicleId: v.id, date: Day.string(date), odometer: nOdo, kind: k,
                                              title: title.isEmpty ? nil : title, cost: Num.parse(cost) ?? 0,
                                              nextDueDistance: (n ?? 0) > 0 ? n : nil, nextDueDate: useNextDate ? Day.string(nextDate) : nil,
                                              note: note.isEmpty ? nil : note, createdAt: existing?.createdAt ?? nowMs()))
                        saved += 1
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog("Delete this service?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) { if let e = existing { store.deleteService(e.id) }; dismiss() }
            } message: { Text("This can't be undone.") }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear {
                guard vehicleId.isEmpty else { return }
                k = existing?.kind ?? kind
                vehicleId = existing?.vehicleId ?? store.activeVehicle?.id ?? ""
                if let e = existing {
                    title = e.title ?? ""; date = Day.date(e.date); odo = Num.n(e.odometer).replacingOccurrences(of: ",", with: "")
                    cost = e.cost > 0 ? Num.n(e.cost, 2).replacingOccurrences(of: ",", with: "") : ""
                    nextOdo = e.nextDueDistance.map { Num.n($0).replacingOccurrences(of: ",", with: "") } ?? ""
                    if let d = e.nextDueDate { useNextDate = true; nextDate = Day.date(d) }
                    note = e.note ?? ""
                }
            }
        }
    }
}
