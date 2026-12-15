import SwiftUI

struct TripFormView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let existing: Trip?

    @State private var vehicleId = ""
    @State private var date = Date.now
    @State private var start = ""
    @State private var end = ""
    @State private var purpose: TripPurpose = .work
    @State private var note = ""
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var saved = 0

    var body: some View {
        let unit = store.settings.distanceUnit.rawValue
        let vehicle = store.data.vehicles.first { $0.id == vehicleId }
        let nStart = Num.parse(start), nEnd = Num.parse(end)
        let distance = nStart.flatMap { s in nEnd.map { $0 - s } }
        let valid = vehicle != nil && (nStart ?? -1) >= 0 && (distance ?? 0) > 0

        NavigationStack {
            Form {
                if let e = existing, e.isGPS { TripRouteSection(trip: e) }
                if store.data.vehicles.count > 1 && existing == nil {
                    Picker(L("Vehicle"), selection: $vehicleId) { ForEach(store.data.vehicles) { Text($0.name).tag($0.id) } }
                        .onChange(of: vehicleId) { _, id in
                            if existing == nil, let v = store.data.vehicles.first(where: { $0.id == id }) { start = Num.plain(store.data.currentOdometer(v), 0) }
                        }
                }
                Section {
                    Picker(L("Purpose"), selection: $purpose) {
                        ForEach(TripPurpose.allCases) { Text($0.label).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                }
                Section {
                    NumberField(title: L("Start odometer"), text: $start, unit: unit)
                    NumberField(title: L("End odometer"), text: $end, unit: unit)
                    OdometerWarning(vehicleId: vehicleId, odometer: nEnd, date: date, excluding: existing?.id)
                    DatePicker(L("Date"), selection: $date, in: ...Date.now, displayedComponents: .date)
                } footer: {
                    if let distance, distance > 0 {
                        Text(L("Trip distance: %@", "\(Num.n(distance)) \(unit)"))
                    } else if tried && !valid {
                        Text(L("The end reading must be higher than the start.")).foregroundStyle(.red)
                    }
                }
                Section { TextField(L("Note (optional)"), text: $note, axis: .vertical).lineLimit(2...5) }

                if existing != nil { Section { Button(L("Delete trip"), role: .destructive) { confirmDelete = true } } }
            }
            .navigationTitle(existing == nil ? L("New trip") : L("Edit trip"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(L("Save"), systemImage: "checkmark") {
                        tried = true
                        guard valid, let v = vehicle, let nStart, let nEnd else { return }
                        // Start from the existing trip so a GPS route and its numbers survive an edit.
                        var t = existing ?? Trip(id: newId(), vehicleId: v.id, date: "", startOdometer: 0, endOdometer: 0, purpose: purpose, createdAt: nowMs())
                        t.vehicleId = v.id; t.date = Day.string(date); t.startOdometer = nStart; t.endOdometer = nEnd
                        t.purpose = purpose; t.note = note.nilIfBlank
                        store.save(t)
                        saved += 1
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog(L("Delete this trip?"), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(L("Delete"), role: .destructive) { if let e = existing { store.deleteTrip(e.id) }; dismiss() }
            } message: { Text(L("This can't be undone.")) }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear {
                guard vehicleId.isEmpty else { return }
                vehicleId = existing?.vehicleId ?? store.activeVehicle?.id ?? ""
                if let e = existing {
                    date = Day.date(e.date); start = Num.plain(e.startOdometer, 0); end = Num.plain(e.endOdometer, 0)
                    purpose = e.purpose; note = e.note ?? ""
                } else if let v = store.activeVehicle {
                    start = Num.plain(store.data.currentOdometer(v), 0)
                }
            }
        }
    }
}
