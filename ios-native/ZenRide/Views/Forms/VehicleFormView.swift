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
    @State private var fuelType: FuelType = .petrol
    @State private var fuelType2: FuelType?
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
                    Picker(L("Type"), selection: $type) {
                        ForEach(VehicleType.allCases) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                    .onChange(of: type) { _, t in
                        if !touchedOil { oilKm = Num.plain(t.defaultOilKm, 0); oilMonths = "\(t.defaultOilMonths)" }
                    }
                }
                Section {
                    TextField(L("Name"), text: $name, prompt: Text(type == .car ? L("Family car") : L("Daily rider")))
                    TextField(L("Make (optional)"), text: $make, prompt: Text(type == .car ? L("Make, e.g. Toyota") : L("Make, e.g. Suzuki")))
                    TextField(L("Model (optional)"), text: $model, prompt: Text(type == .car ? L("Model, e.g. Axio") : L("Model, e.g. Access 125")))
                    NumberField(title: L("Year"), text: $year, prompt: L("Optional"))
                    TextField(L("Plate (optional)"), text: $plate)
                } header: { Text(L("Details")) } footer: {
                    if tried && !nameOK { Text(L("Give it a name.")).foregroundStyle(.red) }
                }
                Section {
                    NumberField(title: L("Odometer today"), text: $odo, unit: s.distanceUnit.rawValue)
                }
                Section {
                    Picker(L("Fuel type"), selection: $fuelType) { ForEach(FuelType.allCases) { Text($0.label).tag($0) } }
                    Picker(L("Also runs on"), selection: $fuelType2) {
                        Text(L("Nothing else")).tag(FuelType?.none)
                        ForEach(FuelType.allCases.filter { $0 != fuelType }) { Text($0.label).tag(FuelType?.some($0)) }
                    }
                    NumberField(title: fuelType == .cng ? L("Cylinder size") : L("Tank size"), text: $tank, unit: fuelType.unit(s), prompt: L("Optional"))
                } header: { Text(L("Fuel")) } footer: {
                    Text(L("Set once; fill-ups, prices and mileage use it everywhere. Pick a second fuel for dual-fuel vehicles, like a CNG car that also takes petrol."))
                }
                .onChange(of: fuelType) { _, f in if fuelType2 == f { fuelType2 = nil } }
                Section {
                    NumberField(title: L("Every"), text: Binding(get: { oilKm }, set: { oilKm = $0; touchedOil = true }), unit: s.distanceUnit.rawValue)
                    NumberField(title: L("Or every"), text: Binding(get: { oilMonths }, set: { oilMonths = $0; touchedOil = true }), unit: L("months"))
                } header: { Text(L("Engine oil interval")) } footer: {
                    Text(L("Whichever comes first. Mineral oil usually needs changing sooner than synthetic — check your manual."))
                }
                if let e = existing {
                    Section {
                        ShareLink(item: ExportFile(name: AppData.shareFileName(e), type: .json, data: Store.encode(store.data.sharing(e))),
                                  preview: SharePreview("ZenRide · \(e.name)")) {
                            Label(L("Share vehicle"), systemImage: "square.and.arrow.up")
                        }
                    } footer: {
                        Text(L("Sends this vehicle and its whole log as a file. Importing it on another phone combines the two logs."))
                    }
                    Section { Button(L("Delete vehicle"), role: .destructive) { confirmDelete = true } }
                }
            }
            .navigationTitle(existing == nil ? L("New vehicle") : L("Edit vehicle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(L("Save"), systemImage: "checkmark") {
                        tried = true
                        guard nameOK else { return }
                        let y = Int(year) ?? 0
                        store.save(Vehicle(id: existing?.id ?? newId(), name: name.trimmingCharacters(in: .whitespaces).isEmpty ? fallback : name,
                                           type: type, make: make.nilIfBlank, model: model.nilIfBlank,
                                           year: y > 1900 ? y : nil, plate: plate.nilIfBlank,
                                           tankCapacity: Num.parse(tank).flatMap { $0 > 0 ? $0 : nil },
                                           fuelType: fuelType, fuelType2: fuelType2 == fuelType ? nil : fuelType2, startOdometer: Num.parse(odo) ?? 0,
                                           oilIntervalDistance: Num.parse(oilKm) ?? 0, oilIntervalMonths: Int(oilMonths) ?? 0,
                                           createdAt: existing?.createdAt ?? nowMs()))
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog(L("Delete %@?", existing?.name ?? L("vehicle")), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(L("Delete vehicle"), role: .destructive) { if let e = existing { store.deleteVehicle(e.id) }; dismiss() }
            } message: { Text(L("This also deletes its fill-ups, services, expenses and trips. Its documents are kept as personal papers.")) }
            .onAppear {
                guard !loaded, let e = existing else { loaded = true; return }
                loaded = true
                type = e.type; name = e.name; make = e.make ?? ""; model = e.model ?? ""; year = e.year.map(String.init) ?? ""
                plate = e.plate ?? ""; odo = Num.plain(e.startOdometer, 0)
                tank = e.tankCapacity.map { Num.plain($0, 1) } ?? ""
                fuelType = e.mainFuel; fuelType2 = e.fuelType2
                oilKm = Num.plain(e.oilIntervalDistance, 0); oilMonths = "\(e.oilIntervalMonths)"
                touchedOil = true
            }
        }
    }
}
