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
    @State private var photo: String?
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var saved = 0

    var body: some View {
        let s = store.settings
        let unit = s.distanceUnit.rawValue
        let vehicle = store.data.vehicles.first { $0.id == vehicleId }
        let isOil = k == .engine_oil
        let nOdo = Num.parse(odo)
        let suggestOdo = isOil ? vehicle.flatMap { v in nOdo.map { $0 + v.oilIntervalDistance } } : nil
        let suggestDate = isOil ? vehicle.flatMap { v in v.oilIntervalMonths > 0 ? Day.addMonths(Day.string(date), v.oilIntervalMonths) : nil } : nil

        NavigationStack {
            Form {
                if store.data.vehicles.count > 1 && existing == nil {
                    Picker(L("Vehicle"), selection: $vehicleId) { ForEach(store.data.vehicles) { Text($0.name).tag($0.id) } }
                }
                Section {
                    Picker(L("Service"), selection: $k) {
                        ForEach(ServiceKind.allCases) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                    if [.other, .repair, .general].contains(k) { TextField(L("Title (optional)"), text: $title) }
                    NumberField(title: L("Odometer"), text: $odo, unit: unit,
                                prompt: vehicle.map { Num.plain(store.data.currentOdometer($0), 0) } ?? "0")
                    OdometerWarning(vehicleId: vehicleId, odometer: nOdo, date: date, excluding: existing?.id)
                    NumberField(title: L("Cost"), text: $cost, unit: s.currency.trimmingCharacters(in: .whitespaces))
                    DatePicker(L("Date"), selection: $date, in: ...Date.now, displayedComponents: .date)
                } footer: {
                    if tried && nOdo == nil { Text(L("Enter the odometer reading.")).foregroundStyle(.red) }
                }

                Section {
                    NumberField(title: L("At odometer"), text: $nextOdo, unit: unit, prompt: suggestOdo.map { Num.plain($0, 0) } ?? "—")
                    Toggle(L("Remind by date"), isOn: $useNextDate)
                    if useNextDate { DatePicker(L("Due on"), selection: $nextDate, in: date..., displayedComponents: .date) }
                } header: {
                    Text(isOil ? L("Next oil change") : L("Remind me next time"))
                } footer: {
                    if isOil, let v = vehicle {
                        let every = "\(Num.n(v.oilIntervalDistance)) \(unit)"
                        let when = suggestDate.map { " (\(Day.short($0)))" } ?? ""
                        Text(v.oilIntervalMonths > 0
                            ? L("Leave empty to use this vehicle's interval: every %1$@ or %2$@ months%3$@, whichever comes first.", every, "\(v.oilIntervalMonths)", when)
                            : L("Leave empty to use this vehicle's interval: every %1$@%2$@.", every, when))
                    }
                }

                Section { TextField(isOil ? L("Brand and grade, e.g. 10W-40") : L("Note (optional)"), text: $note, axis: .vertical).lineLimit(2...5) }

                PhotoField(photo: $photo)

                if existing != nil { Section { Button(L("Delete service"), role: .destructive) { confirmDelete = true } } }
            }
            .navigationTitle(existing == nil ? L("New service") : L("Edit service"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(L("Save"), systemImage: "checkmark") {
                        tried = true
                        guard let v = vehicle, let nOdo else { return }
                        let n = Num.parse(nextOdo)
                        store.save(ServiceLog(id: existing?.id ?? newId(), vehicleId: v.id, date: Day.string(date), odometer: nOdo, kind: k,
                                              title: title.nilIfBlank, cost: Num.parse(cost) ?? 0,
                                              nextDueDistance: (n ?? 0) > 0 ? n : nil, nextDueDate: useNextDate ? Day.string(nextDate) : nil,
                                              note: note.nilIfBlank, photo: photo, createdAt: existing?.createdAt ?? nowMs()))
                        saved += 1
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog(L("Delete this service?"), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(L("Delete"), role: .destructive) { if let e = existing { store.deleteService(e.id) }; dismiss() }
            } message: { Text(L("This can't be undone.")) }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear {
                guard vehicleId.isEmpty else { return }
                k = existing?.kind ?? kind
                vehicleId = existing?.vehicleId ?? store.activeVehicle?.id ?? ""
                if let e = existing {
                    title = e.title ?? ""; date = Day.date(e.date); odo = Num.plain(e.odometer, 0)
                    cost = e.cost > 0 ? Num.plain(e.cost) : ""
                    nextOdo = e.nextDueDistance.map { Num.plain($0, 0) } ?? ""
                    if let d = e.nextDueDate { useNextDate = true; nextDate = Day.date(d) }
                    note = e.note ?? ""; photo = e.photo
                }
            }
        }
    }
}
