import SwiftUI

struct HomeView: View {
    @Environment(Store.self) private var store
    @State private var editor: Editor?

    var body: some View {
        NavigationStack {
            if let v = store.activeVehicle {
                content(v)
                    .navigationTitle(v.name)
                    .navigationSubtitle(v.subtitle)
                    // Tap the title to switch vehicles (native title menu).
                    .toolbarTitleMenu {
                        ForEach(store.data.vehicles) { other in
                            Button {
                                store.setActive(other.id)
                            } label: {
                                if other.id == v.id { Label(other.name, systemImage: "checkmark") } else { Text(other.name) }
                            }
                        }
                        Divider()
                        Button("Add vehicle", systemImage: "plus") { editor = .vehicle(nil) }
                        Button("Edit \(v.name)", systemImage: "pencil") { editor = .vehicle(v) }
                    }
                    .editorSheet($editor)
            }
        }
    }

    private func content(_ v: Vehicle) -> some View {
        let s = store.settings
        let stats = store.data.stats(v)
        let month = store.data.monthlySpend(v.id, months: 1).first
        let econ = Dictionary(uniqueKeysWithValues: stats.segments.map { ($0.endId, $0.economy) })
        let recent = Array(Entry.sorted(store.data.fuel(for: v.id).map(Entry.fuel) + store.data.services(for: v.id).map(Entry.service)).prefix(4))
        let others = store.data.otherReminders(v)

        return ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                CoverCard(vehicle: v, odometer: stats.odometer)

                HStack(spacing: 8) {
                    StatTile(title: stats.estimated ? "Average ≈" : "Average", value: stats.avgEconomy.map { Num.n($0, 1) }, unit: s.economyUnit, tone: .lilac)
                    StatTile(title: "Last fill", value: stats.lastEconomy.map { Num.n($0, 1) }, unit: s.economyUnit, tone: .sky)
                    StatTile(title: "This month", value: Num.money((month?.total) ?? 0, s), unit: "spent", tone: .rose)
                }
                if stats.avgEconomy == nil {
                    Text(stats.fills == 0 ? "Log a fill-up to start tracking mileage." : "Mileage appears after your next fill-up — any amount works.")
                        .font(.footnote).foregroundStyle(.secondary).padding(.horizontal, 6)
                }

                HStack(spacing: 10) {
                    Button { editor = .fuel(nil) } label: {
                        Label("Add fuel", systemImage: "fuelpump").frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(.sun)
                    .foregroundStyle(Color.ink)
                    Button { editor = .service(nil, .engine_oil) } label: {
                        Label("Service", systemImage: "wrench.adjustable").frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.glass)
                }
                .font(.headline)
                .padding(.top, 4)

                SectionTitle(text: "Maintenance")
                let oil = store.data.oilReminder(v)
                Button { editor = .service(nil, .engine_oil) } label: { ReminderCard(reminder: oil, tone: .sky) }
                    .buttonStyle(.plain)
                ForEach(Array(others.enumerated()), id: \.element.id) { i, r in
                    Button { editor = .service(nil, r.kind) } label: { ReminderCard(reminder: r, tone: [Tone.rose, .lilac, .sky][i % 3]) }
                        .buttonStyle(.plain)
                }

                SectionTitle(text: "Recent")
                if recent.isEmpty {
                    Text("Nothing logged yet. Start with your next fill-up.")
                        .font(.subheadline).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity).padding(28)
                        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26))
                } else {
                    VStack(spacing: 8) {
                        ForEach(recent) { e in
                            Button {
                                switch e {
                                case let .fuel(f): editor = .fuel(f)
                                case let .service(x): editor = .service(x, x.kind)
                                }
                            } label: {
                                EntryRow(entry: e, economy: { if case let .fuel(f) = e { econ[f.id] } else { nil } }())
                                    .padding(12)
                                    .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
    }
}

struct StatTile: View {
    let title: String
    let value: String?
    let unit: String
    let tone: Tone
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value ?? "—").font(.title3.weight(.bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                .foregroundStyle(value == nil ? .secondary : .primary)
            Text(unit).font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14).padding(.vertical, 12)
        .background(tone.fill, in: .rect(cornerRadius: 24, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}
