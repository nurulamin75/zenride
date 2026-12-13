import SwiftUI

struct ExpenseFormView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let existing: ExpenseLog?

    @State private var vehicleId = ""
    @State private var kind: ExpenseKind = .parking
    @State private var title = ""
    @State private var amount = ""
    @State private var date = Date.now
    @State private var odo = ""
    @State private var note = ""
    @State private var photo: String?
    @State private var confirmDelete = false
    @State private var tried = false
    @State private var saved = 0

    var body: some View {
        let s = store.settings
        let vehicle = store.data.vehicles.first { $0.id == vehicleId }
        let nAmount = Num.parse(amount)
        let nOdo = Num.parse(odo)
        let valid = vehicle != nil && (nAmount ?? 0) > 0

        NavigationStack {
            Form {
                if store.data.vehicles.count > 1 && existing == nil {
                    Picker(L("Vehicle"), selection: $vehicleId) { ForEach(store.data.vehicles) { Text($0.name).tag($0.id) } }
                }
                Section {
                    Picker(L("Type"), selection: $kind) {
                        ForEach(ExpenseKind.allCases) { Label($0.label, systemImage: $0.symbol).tag($0) }
                    }
                    if kind.hasTitle {
                        TextField(L("Title (optional)"), text: $title, prompt: Text(kind == .accessory ? L("Helmet, phone mount…") : L("What was it for?")))
                    }
                    NumberField(title: L("Amount"), text: $amount, unit: s.currency.trimmingCharacters(in: .whitespaces))
                    DatePicker(L("Date"), selection: $date, in: ...Date.now, displayedComponents: .date)
                } footer: {
                    if tried && !valid { Text(L("Enter the amount.")).foregroundStyle(.red) }
                }

                Section {
                    NumberField(title: L("Odometer"), text: $odo, unit: s.distanceUnit.rawValue, prompt: L("Optional"))
                    OdometerWarning(vehicleId: vehicleId, odometer: nOdo, date: date, excluding: existing?.id)
                    TextField(L("Note (optional)"), text: $note, axis: .vertical).lineLimit(2...5)
                }

                PhotoField(photo: $photo)

                if existing != nil { Section { Button(L("Delete expense"), role: .destructive) { confirmDelete = true } } }
            }
            .navigationTitle(existing == nil ? L("New expense") : L("Edit expense"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(L("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(L("Save"), systemImage: "checkmark") {
                        tried = true
                        guard valid, let v = vehicle, let nAmount else { return }
                        store.save(ExpenseLog(id: existing?.id ?? newId(), vehicleId: v.id, date: Day.string(date), kind: kind,
                                              title: kind.hasTitle ? title.nilIfBlank : nil, amount: nAmount,
                                              odometer: (nOdo ?? 0) > 0 ? nOdo : nil, note: note.nilIfBlank, photo: photo,
                                              createdAt: existing?.createdAt ?? nowMs()))
                        saved += 1
                        dismiss()
                    }
                    .buttonStyle(.glassProminent)
                }
            }
            .confirmationDialog(L("Delete this expense?"), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(L("Delete"), role: .destructive) { if let e = existing { store.deleteExpense(e.id) }; dismiss() }
            } message: { Text(L("This can't be undone.")) }
            .sensoryFeedback(.success, trigger: saved)
            .onAppear {
                guard vehicleId.isEmpty else { return }
                vehicleId = existing?.vehicleId ?? store.activeVehicle?.id ?? ""
                if let e = existing {
                    kind = e.kind; title = e.title ?? ""; amount = Num.plain(e.amount); date = Day.date(e.date)
                    odo = e.odometer.map { Num.plain($0, 0) } ?? ""; note = e.note ?? ""; photo = e.photo
                }
            }
        }
    }
}
