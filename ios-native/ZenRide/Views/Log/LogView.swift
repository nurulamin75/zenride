import SwiftUI

struct LogView: View {
    @Environment(Store.self) private var store
    @State private var filter = Filter.all
    @State private var editor: Editor?
    enum Filter: String, CaseIterable { case all = "All", fuel = "Fuel", service = "Service" }

    var body: some View {
        NavigationStack {
            Group {
                if let v = store.activeVehicle { list(v) }
            }
            .navigationTitle("Log")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AddMenu(editor: $editor) } }
            .editorSheet($editor)
        }
    }

    private func list(_ v: Vehicle) -> some View {
        let s = store.settings
        let fuel = store.data.fuel(for: v.id)
        let econ = Dictionary(uniqueKeysWithValues: economySegments(fuel).map { ($0.endId, $0.economy) })
        let all = Entry.sorted(
            (filter == .service ? [] : fuel.map(Entry.fuel)) + (filter == .fuel ? [] : store.data.services(for: v.id).map(Entry.service))
        )
        let groups = Dictionary(grouping: all) { String($0.date.prefix(7)) }.sorted { $0.key > $1.key }

        return List {
            Section {
                Picker("Show", selection: $filter) {
                    ForEach(Filter.allCases, id: \.self) { Text($0.rawValue) }
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }
            if groups.isEmpty {
                ContentUnavailableView("No entries yet", systemImage: "list.bullet.rectangle", description: Text("Fill-ups and services you log will show up here."))
                    .listRowBackground(Color.clear)
            }
            ForEach(groups, id: \.key) { key, items in
                Section {
                    ForEach(items) { e in
                        Button {
                            switch e {
                            case let .fuel(f): editor = .fuel(f)
                            case let .service(x): editor = .service(x, x.kind)
                            }
                        } label: {
                            EntryRow(entry: e, economy: { if case let .fuel(f) = e { econ[f.id] } else { nil } }())
                        }
                        .buttonStyle(.plain)
                        .swipeActions {
                            Button("Delete", systemImage: "trash", role: .destructive) {
                                switch e {
                                case let .fuel(f): store.deleteFuel(f.id)
                                case let .service(x): store.deleteService(x.id)
                                }
                            }
                        }
                    }
                } header: {
                    HStack {
                        Text(Day.date(key + "-01").formatted(.dateTime.month(.wide).year()))
                        Spacer()
                        Text(Num.money(items.reduce(0) { $0 + $1.amount }, s)).monospacedDigit()
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .listSectionSpacing(.compact)
        .animation(.snappy, value: filter)
    }
}
