import SwiftUI

struct VehicleFormView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let existing: Vehicle?

    @State private var type: VehicleType = .motorcycle
    @State private var name = ""
    @State private var make = ""
    @State private var model = ""
    @State private var year = ""
    @State private var plate = ""
    @State private var odo = ""
    @State private var tank = ""
    @State private var oilKm = "2000"
    @State private var oilMonths = "3"
    @State private var touchedOil = false
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var loaded = false

    var body: some View {
        let s = store.settings
        let fallback = [make, model].filter { !$0.isEmpty }.joined(separator: " ")
        let nameOK = !name.trimmingCharacters(in: .whitespaces).isEmpty || !fallback.isEmpty

        NavigationStack {
            Form {
                Section {
                    Picker("Type", selection: $type) {
                        ForEach(VehicleType.allCases) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                    .onChange(of: type) { _, t in
                        if !touchedOil { oilKm = Num.n(t.defaultOilKm).replacingOccurrences(of: ",", with: ""); oilMonths = "\(t.defaultOilMonths)" }
                    }
                }
                Section {
                    TextField("Name", text: $name, prompt: Text(type == .car ? "Family car" : "Daily rider"))
                    TextField("Make (optional)", text: $make, prompt: Text(type == .car ? "Make, e.g. Toyota" : "Make, e.g. Suzuki"))
                    TextField("Model (optional)", text: $model, prompt: Text(type == .car ? "Model, e.g. Axio" : "Model, e.g. Access 125"))
                    NumberField(title: "Year", text: $year, prompt: "Optional")
                    TextField("Plate (optional)", text: $plate)
                } header: { Text("Details") } footer: {
                    if tried && !nameOK { Text("Give it a name.").foregroundStyle(.red) }
                }
                Section {
                    NumberField(title: "Odometer today", text: $odo, unit: s.distanceUnit.rawValue)
                    NumberField(title: "Tank size", text: $tank, unit: s.volumeUnit.rawValue, prompt: "Optional")
                }
                Section {
                    NumberField(title: "Every", text: Binding(get: { oilKm }, set: { oilKm = $0; touchedOil = true }), unit: s.distanceUnit.rawValue)
                    NumberField(title: "Or every", text: Binding(get: { oilMonths }, set: { oilMonths = $0; touchedOil = true }), unit: "months")
                } header: { Text("Engine oil interval") } footer: {
                    Text("Whichever comes first. Mineral oil usually needs changing sooner than synthetic — check your manual.")
                }
                if existing != nil { Section { Button("Delete vehicle", role: .destructive) { confirmDelete = true } } }
            }
            .navigationTitle(existing == nil ? "New vehicle" : "Edit vehicle")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if existing != nil || !store.data.vehicles.isEmpty {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel", systemImage: "xmark") { dismiss() } }
                } else {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel", systemImage: "xmark") { dismiss() } }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", systemImage: "checkmark") {
                        tried = true
                        guard nameOK else { return }
                        let y = Int(year) ?? 0
                        store.save(Vehicle(id: existing?.id ?? newId(), name: name.trimmingCharacters(in: .whitespaces).isEmpty ? fallback : name,
                                           type: type, make: make.isEmpty ? nil : make, model: model.isEmpty ? nil : model,
                                           year: y > 1900 ? y : nil, plate: plate.isEmpty ? nil : plate,
                                           tankCapacity: Num.parse(tank).flatMap { $0 > 0 ? $0 : nil }, startOdometer: Num.parse(odo) ?? 0,
                                           oilIntervalDistance: Num.parse(oilKm) ?? 0, oilIntervalMonths: Int(oilMonths) ?? 0,
                                           cover: existing?.cover, createdAt: existing?.createdAt ?? nowMs()))
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog("Delete \(existing?.name ?? "vehicle")?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete vehicle", role: .destructive) { if let e = existing { store.deleteVehicle(e.id) }; dismiss() }
            } message: { Text("This also deletes its fill-ups and services. This can't be undone.") }
            .onAppear {
                guard !loaded, let e = existing else { loaded = true; return }
                loaded = true
                type = e.type; name = e.name; make = e.make ?? ""; model = e.model ?? ""; year = e.year.map(String.init) ?? ""
                plate = e.plate ?? ""; odo = Num.n(e.startOdometer).replacingOccurrences(of: ",", with: "")
                tank = e.tankCapacity.map { Num.n($0, 1) } ?? ""
                oilKm = Num.n(e.oilIntervalDistance).replacingOccurrences(of: ",", with: ""); oilMonths = "\(e.oilIntervalMonths)"
                touchedOil = true
            }
        }
    }
}
