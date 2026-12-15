import SwiftUI

struct LogView: View {
    @Environment(Store.self) private var store
    @State private var filter = Filter.all
    @State private var editor: Editor?

    enum Filter: CaseIterable {
        case all, fuel, service, expense, trip
        var label: String {
            switch self {
            case .all: L("All")
            case .fuel: L("Fuel")
            case .service: L("Service")
            case .expense: L("Expense")
            case .trip: L("Trip")
            }
        }
        func includes(_ e: Entry) -> Bool {
            switch (self, e) {
            case (.all, _), (.fuel, .fuel), (.service, .service), (.expense, .expense), (.trip, .trip): true
            default: false
            }
        }
    }

    var body: some View {
        NavigationStack {
            Group {
                if let v = store.activeVehicle { list(v) }
            }
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                ScreenHeader(title: L("Ride Log"), background: Color(.systemGroupedBackground)) { AddMenu(editor: $editor, circled: true) }
            }
            .editorSheet($editor)
        }
    }

    private func list(_ v: Vehicle) -> some View {
        let s = store.settings
        let econ = store.data.economyById(v)
        let all = Entry.sorted(Entry.all(store.data, v.id).filter(filter.includes))
        let groups = Dictionary(grouping: all) { String($0.date.prefix(7)) }.sorted { $0.key > $1.key }

        return List {
            Section {
                Picker(L("Show"), selection: $filter) {
                    ForEach(Filter.allCases, id: \.self) { Text($0.label) }
                }
                .pickerStyle(.segmented)
                .controlSize(.large) // taller segments, easier to hit
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }
            if groups.isEmpty {
                ContentUnavailableView(L("No entries yet"), systemImage: "list.bullet.rectangle",
                                       description: Text(L("Fill-ups, services, expenses and trips you log will show up here.")))
                    .listRowBackground(Color.clear)
            }
            ForEach(groups, id: \.key) { key, items in
                Section {
                    ForEach(items) { e in
                        Button { editor = Editor(e) } label: {
                            EntryRow(entry: e, economy: { if case let .fuel(f) = e { econ[f.id] } else { nil } }())
                        }
                        .buttonStyle(.plain)
                        .swipeActions {
                            Button(L("Delete"), systemImage: "trash", role: .destructive) { delete(e) }
                        }
                    }
                } header: {
                    HStack {
                        Text(Day.month(key))
                        Spacer()
                        Text(Num.money(items.reduce(0) { $0 + $1.amount }, s)).monospacedDigit()
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .listSectionSpacing(.compact)
        .contentMargins(.top, 2, for: .scrollContent)
        .animation(.snappy, value: filter)
    }

    private func delete(_ e: Entry) {
        switch e {
        case let .fuel(f): store.deleteFuel(f.id)
        case let .service(x): store.deleteService(x.id)
        case let .expense(x): store.deleteExpense(x.id)
        case let .trip(t): store.deleteTrip(t.id)
        }
    }
}
