import SwiftUI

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
    @State private var fuelType: FuelType = .petrol
    @State private var station = ""
    @State private var note = ""
    @State private var photo: String?
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var saved = 0

    private func str(_ v: Double?) -> String { v.map { $0 == 0 ? "" : Num.plain($0) } ?? "" }

    var body: some View {
        let s = store.settings
        let vehicle = store.data.vehicles.first { $0.id == vehicleId }
        let guess = vehicle.flatMap { store.data.estimatedOdometer($0) } ?? vehicle.map { store.data.currentOdometer($0) } ?? 0
        let nOdo = Num.parse(odo), nVol = Num.parse(vol), nTotal = Num.parse(total)
        let valid = vehicle != nil && (nOdo ?? -1) >= 0 && (nVol ?? 0) > 0 && (nTotal ?? -1) >= 0
        let fuels = vehicle?.fuels ?? [.petrol]
        let vu = fuelType.unit(s)

        NavigationStack {
            Form {
                if store.data.vehicles.count > 1 && existing == nil {
                    Picker(L("Vehicle"), selection: $vehicleId) {
                        ForEach(store.data.vehicles) { Text($0.name).tag($0.id) }
                    }
                    .onChange(of: vehicleId) { _, id in
                        if existing == nil, let v = store.data.vehicles.first(where: { $0.id == id }) { pick(v.mainFuel, vehicleId: id) }
                    }
                }
                if fuels.count > 1 {
                    Section {
                        Picker(L("Fuel type"), selection: Binding(get: { fuelType }, set: { pick($0, vehicleId: vehicleId) })) {
                            ForEach(fuels) { Text($0.label).tag($0) }
                        }
                        .pickerStyle(.segmented)
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())
                    }
                }
                Section {
                    NumberField(title: L("Odometer"), text: $odo, unit: s.distanceUnit.rawValue, prompt: guess > 0 ? Num.plain(guess, 0) : "0")
                    OdometerWarning(vehicleId: vehicleId, odometer: nOdo, date: date, excluding: existing?.id)
                    NumberField(title: L("Fuel added"), text: Binding(get: { vol }, set: { vol = $0; recalc(from: .volume) }), unit: vu, prompt: "0.00")
                    NumberField(title: fuels.count > 1 ? L("Price / %@", vu) : "\(fuelType.label) · \(L("Price / %@", vu))", text: Binding(get: { price }, set: { price = $0; recalc(from: .price) }),
                                unit: s.currency.trimmingCharacters(in: .whitespaces), prompt: "0.00")
                    NumberField(title: L("Total paid"), text: Binding(get: { total }, set: { total = $0; recalc(from: .total) }), unit: s.currency.trimmingCharacters(in: .whitespaces))
                    DatePicker(L("Date"), selection: $date, in: ...Date.now, displayedComponents: .date)
                } footer: {
                    if tried && !valid { Text(L("Enter the odometer, fuel added and total paid.")).foregroundStyle(.red) }
                }

                Section {
                    Toggle(L("Filled the tank to full"), isOn: $full)
                } footer: {
                    Text(L("Optional. Mileage works either way — full fills make it exact."))
                }

                if let seg = preview(vehicle) {
                    Section {
                        LabeledContent(seg.exact ? L("Mileage since last full tank") : L("Mileage since last fill (estimate)")) {
                            Text("\(Num.n(seg.economy, 1)) \(fuelType.economyUnit(s))").fontWeight(.semibold).monospacedDigit()
                        }
                    }
                    .listRowBackground(Color.lilac)
                }

                Section {
                    TextField(L("Station (optional)"), text: $station)
                    TextField(L("Note (optional)"), text: $note, axis: .vertical).lineLimit(2...5)
                }

                PhotoField(photo: $photo)

                if existing != nil {
                    Section { Button(L("Delete fill-up"), role: .destructive) { confirmDelete = true } }
                }
            }
            .navigationTitle(existing == nil ? L("New fuel log") : L("Edit fuel log"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(L("Save"), systemImage: "checkmark") {
                        tried = true
                        guard valid, let v = vehicle, let nOdo, let nVol, let nTotal else { return }
                        let p = Num.parse(price) ?? 0
                        store.save(FuelLog(id: existing?.id ?? newId(), vehicleId: v.id, date: Day.string(date), odometer: nOdo, volume: nVol,
                                           pricePerUnit: p > 0 ? p : nTotal / nVol, total: nTotal, fuelType: fuelType, full: full,
                                           station: station.nilIfBlank, note: note.nilIfBlank, photo: photo,
                                           createdAt: existing?.createdAt ?? nowMs()))
                        saved += 1
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog(L("Delete this fill-up?"), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(L("Delete"), role: .destructive) {
                    if let e = existing { store.deleteFuel(e.id) }
                    dismiss()
                }
            } message: { Text(L("This can't be undone.")) }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear(perform: load)
        }
    }

    /// Switching vehicle or fuel brings that fuel's last price along (new fill-ups only).
    private func pick(_ f: FuelType, vehicleId id: String) {
        fuelType = f
        guard existing == nil else { return }
        let p = store.data.lastPrice(id, fuel: f)
        price = str(p)
        if let p, let v = Num.parse(vol), v > 0 { total = str(v * p) }
        station = store.data.lastStation(id, fuel: f) ?? ""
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
                            pricePerUnit: Num.parse(price) ?? 0, total: Num.parse(total) ?? 0, fuelType: fuelType, full: full, createdAt: existing?.createdAt ?? nowMs())
        let list = (store.data.fuel(for: vehicle.id, fuel: fuelType).filter { $0.id != draft.id } + [draft]).sorted(by: AppData.byOdo)
        return economySegments(list).first { $0.endId == draft.id }
    }

    private func load() {
        guard vehicleId.isEmpty else { return }
        if let e = existing {
            vehicleId = e.vehicleId
            date = Day.date(e.date)
            odo = Num.plain(e.odometer, 1)
            vol = str(e.volume); price = str(e.pricePerUnit); total = str(e.total)
            fuelType = e.fuel(store.data.vehicles.first { $0.id == e.vehicleId })
            full = e.full; station = e.station ?? ""; note = e.note ?? ""; photo = e.photo
        } else {
            vehicleId = store.activeVehicle?.id ?? ""
            fuelType = store.activeVehicle?.mainFuel ?? .petrol
            let history = store.data.fuel(for: vehicleId, fuel: fuelType).sorted { $0.date < $1.date }
            price = str(store.data.lastPrice(vehicleId, fuel: fuelType))
            full = history.last?.full ?? false // remember what this rider usually does
            station = store.data.lastStation(vehicleId, fuel: fuelType) ?? ""
        }
    }
}
