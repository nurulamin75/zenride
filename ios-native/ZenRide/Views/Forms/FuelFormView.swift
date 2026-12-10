import SwiftUI

/// Number field that keeps the user's text (so "4." or "4,5" don't get reformatted while typing).
struct NumberField: View {
    let title: String
    @Binding var text: String
    var unit: String? = nil
    var prompt: String = "0"
    var body: some View {
        LabeledContent {
            HStack(spacing: 6) {
                TextField(title, text: $text, prompt: Text(prompt))
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                    .monospacedDigit()
                if let unit { Text(unit).foregroundStyle(.secondary) }
            }
        } label: { Text(title) }
    }
}

struct FuelFormView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let existing: FuelLog?

    @State private var vehicleId = ""
    @State private var date = Date.now
    @State private var odo = ""
    @State private var vol = ""
    @State private var price = ""
    @State private var total = ""
    @State private var full = false
    @State private var station = ""
    @State private var note = ""
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var saved = 0

    private func str(_ v: Double?) -> String { v.map { $0 == 0 ? "" : Num.n($0, 2).replacingOccurrences(of: ",", with: "") } ?? "" }

    var body: some View {
        let s = store.settings
        let vehicle = store.data.vehicles.first { $0.id == vehicleId }
        let lastOdo = vehicle.map { v in store.data.fuel(for: v.id).filter { $0.id != existing?.id }.map(\.odometer).max() ?? store.data.currentOdometer(v) } ?? 0
        let nOdo = Num.parse(odo), nVol = Num.parse(vol), nTotal = Num.parse(total)
        let valid = vehicle != nil && (nOdo ?? -1) >= 0 && (nVol ?? 0) > 0 && (nTotal ?? -1) >= 0

        NavigationStack {
            Form {
                if store.data.vehicles.count > 1 && existing == nil {
                    Picker("Vehicle", selection: $vehicleId) {
                        ForEach(store.data.vehicles) { Text($0.name).tag($0.id) }
                    }
                }
                Section {
                    NumberField(title: "Odometer", text: $odo, unit: s.distanceUnit.rawValue, prompt: lastOdo > 0 ? Num.n(lastOdo).replacingOccurrences(of: ",", with: "") : "0")
                    if let n = nOdo, existing == nil, n < lastOdo {
                        Text("Lower than the last reading (\(Num.n(lastOdo)))").font(.footnote).foregroundStyle(Color.warnText)
                    }
                    NumberField(title: "Fuel added", text: Binding(get: { vol }, set: { vol = $0; recalc(from: .volume) }), unit: s.volumeUnit.rawValue, prompt: "0.00")
                    NumberField(title: "Price / \(s.volumeUnit.rawValue)", text: Binding(get: { price }, set: { price = $0; recalc(from: .price) }), unit: s.currency.trimmingCharacters(in: .whitespaces), prompt: "0.00")
                    NumberField(title: "Total paid", text: Binding(get: { total }, set: { total = $0; recalc(from: .total) }), unit: s.currency.trimmingCharacters(in: .whitespaces))
                    DatePicker("Date", selection: $date, in: ...Date.now, displayedComponents: .date)
                } footer: {
                    if tried && !valid { Text("Enter the odometer, fuel added and total paid.").foregroundStyle(.red) }
                }

                Section {
                    Toggle("Filled the tank to full", isOn: $full)
                } footer: {
                    Text("Optional. Mileage works either way — full fills make it exact.")
                }

                if let seg = preview(vehicle) {
                    Section {
                        LabeledContent(seg.exact ? "Mileage since last full tank" : "Mileage since last fill (estimate)") {
                            Text("\(Num.n(seg.economy, 1)) \(s.economyUnit)").fontWeight(.semibold).monospacedDigit()
                        }
                    }
                    .listRowBackground(Color.lilac)
                }

                Section {
                    TextField("Station (optional)", text: $station)
                    TextField("Note (optional)", text: $note, axis: .vertical).lineLimit(2...5)
                }

                if existing != nil {
                    Section { Button("Delete fill-up", role: .destructive) { confirmDelete = true } }
                }
            }
            .navigationTitle(existing == nil ? "New fuel log" : "Edit fuel log")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", systemImage: "checkmark") {
                        tried = true
                        guard valid, let v = vehicle, let nOdo, let nVol, let nTotal else { return }
                        let p = Num.parse(price) ?? 0
                        store.save(FuelLog(id: existing?.id ?? newId(), vehicleId: v.id, date: Day.string(date), odometer: nOdo, volume: nVol,
                                           pricePerUnit: p > 0 ? p : nTotal / nVol, total: nTotal, full: full,
                                           station: station.isEmpty ? nil : station, note: note.isEmpty ? nil : note,
                                           createdAt: existing?.createdAt ?? nowMs()))
                        saved += 1
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog("Delete this fill-up?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    if let e = existing { store.deleteFuel(e.id) }
                    dismiss()
                }
            } message: { Text("This can't be undone.") }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear(perform: load)
        }
    }

    private enum Field { case volume, price, total }

    /// Any two of volume / price / total fill in the third.
    private func recalc(from field: Field) {
        let v = Num.parse(vol), p = Num.parse(price), t = Num.parse(total)
        switch field {
        case .volume, .price:
            if let v, let p, v > 0, p > 0 { total = str(v * p) }
        case .total:
            if let t, let p, t > 0, p > 0 { vol = str(t / p) }
            else if let t, let v, t > 0, v > 0 { price = str(t / v) }
        }
    }

    private func preview(_ vehicle: Vehicle?) -> EconomySegment? {
        guard let vehicle, let o = Num.parse(odo), o > 0, let v = Num.parse(vol), v > 0 else { return nil }
        let draft = FuelLog(id: existing?.id ?? "__draft", vehicleId: vehicle.id, date: Day.string(date), odometer: o, volume: v,
                            pricePerUnit: Num.parse(price) ?? 0, total: Num.parse(total) ?? 0, full: full, createdAt: existing?.createdAt ?? nowMs())
        let list = (store.data.fuel(for: vehicle.id).filter { $0.id != draft.id } + [draft]).sorted(by: AppData.byOdo)
        return economySegments(list).first { $0.endId == draft.id }
    }

    private func load() {
        guard vehicleId.isEmpty else { return }
        if let e = existing {
            vehicleId = e.vehicleId
            date = Day.date(e.date)
            odo = Num.n(e.odometer, 1).replacingOccurrences(of: ",", with: "")
            vol = str(e.volume); price = str(e.pricePerUnit); total = str(e.total)
            full = e.full; station = e.station ?? ""; note = e.note ?? ""
        } else {
            vehicleId = store.activeVehicle?.id ?? ""
            let history = store.data.fuel(for: vehicleId).sorted { $0.date < $1.date }
            price = str(history.last?.pricePerUnit)
            full = history.last?.full ?? false // remember what this rider usually does
        }
    }
}
