import SwiftUI

struct HomeView: View {
    @Environment(Store.self) private var store
    @State private var editor: Editor?
    private let router = Router.shared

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
                        Button(L("Add vehicle"), systemImage: "plus") { editor = .vehicle(nil) }
                        Button(L("Edit %@", v.name), systemImage: "pencil") { editor = .vehicle(v) }
                    }
                    .toolbar { ToolbarItem(placement: .topBarTrailing) { AddMenu(editor: $editor) } }
                    .editorSheet($editor)
            }
        }
        .onChange(of: router.quickAdd, initial: true) { _, add in
            guard let add else { return }
            editor = add == .fuel ? .fuel(nil) : .expense(nil)
            router.quickAdd = nil
        }
    }

    private func content(_ v: Vehicle) -> some View {
        let s = store.settings
        let unit = s.distanceUnit.rawValue
        let stats = store.data.stats(v)
        let month = store.data.monthlySpend(v.id, months: 1).first
        let econ = Dictionary(uniqueKeysWithValues: stats.segments.map { ($0.endId, $0.economy) })
        let recent = Array(Entry.sorted(Entry.all(store.data, v.id)).prefix(4))
        let others = store.data.otherReminders(v)
        let papers = store.data.docReminders(v.id)

        return ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                CoverCard(vehicle: v, odometer: stats.odometer)

                HStack(spacing: 8) {
                    StatTile(title: stats.estimated ? L("Average ≈") : L("Average"), value: stats.avgEconomy.map { Num.n($0, 1) }, unit: s.economyUnit, tone: .lilac)
                    StatTile(title: L("Last fill"), value: stats.lastEconomy.map { Num.n($0, 1) }, unit: s.economyUnit, tone: .sky)
                    StatTile(title: L("This month"), value: Num.money((month?.total) ?? 0, s), unit: L("spent"), tone: .rose)
                }
                if stats.avgEconomy == nil {
                    Text(stats.fills == 0 ? L("Log a fill-up to start tracking mileage.") : L("Mileage appears after your next fill-up — any amount works."))
                        .font(.footnote).foregroundStyle(.secondary).padding(.horizontal, 6)
                } else if let range = stats.range {
                    Label(L("A full tank goes about %@", "\(Num.n(range)) \(unit)"), systemImage: "fuelpump")
                        .font(.footnote).foregroundStyle(.secondary).padding(.horizontal, 6)
                }

                if let drop = mileageDrop(stats.segments) {
                    WarningCard(symbol: "gauge.with.dots.needle.33percent",
                          text: L("Mileage dropped %@%% — check tyre pressure, chain and air filter", Num.n(drop * 100)))
                }

                HStack(spacing: 10) {
                    Button { editor = .fuel(nil) } label: {
                        Label(L("Add fuel"), systemImage: "fuelpump").frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(.sun)
                    .foregroundStyle(Color.ink)
                    Button { editor = .service(nil, .engine_oil) } label: {
                        Label(L("Service"), systemImage: "wrench.adjustable").frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.glass)
                }
                .font(.headline)
                .padding(.top, 4)

                SectionTitle(text: L("Maintenance"))
                let oil = store.data.oilReminder(v)
                Button { editor = .service(nil, .engine_oil) } label: { ReminderCard(reminder: oil, tone: .sky) }
                    .buttonStyle(.plain)
                ForEach(Array(others.enumerated()), id: \.element.id) { i, r in
                    Button { editor = .service(nil, r.kind) } label: { ReminderCard(reminder: r, tone: [Tone.rose, .lilac, .sky][i % 3]) }
                        .buttonStyle(.plain)
                }

                SectionTitle(text: L("Documents"), trailing: AnyView(NavigationLink(L("All")) { DocumentsView() }.font(.subheadline)))
                VStack(spacing: 8) {
                    ForEach(papers) { r in
                        Button { editor = .document(r.doc) } label: { DocRow(doc: r.doc).padding(12).background(Color.rose, in: .rect(cornerRadius: 26, style: .continuous)) }
                            .buttonStyle(.plain)
                    }
                    if papers.isEmpty {
                        NavigationLink { DocumentsView() } label: {
                            HStack(spacing: 14) {
                                Bubble(symbol: "doc.text", size: 44)
                                Text(store.data.docs.isEmpty ? L("Keep your licence and papers here") : L("Nothing expiring soon"))
                                    .font(.subheadline.weight(.medium))
                                Spacer()
                                Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                            }
                            .padding(12)
                            .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }

                SectionTitle(text: L("Recent"))
                if recent.isEmpty {
                    Text(L("Nothing logged yet. Start with your next fill-up."))
                        .font(.subheadline).foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity).padding(28)
                        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26))
                } else {
                    VStack(spacing: 8) {
                        ForEach(recent) { e in
                            Button { editor = Editor(e) } label: {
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

/// A warning card on Home (mileage drop).
private struct WarningCard: View {
    let symbol: String
    let text: String
    var body: some View {
        HStack(spacing: 14) {
            Bubble(symbol: symbol, size: 44)
            Text(text).font(.subheadline.weight(.medium)).foregroundStyle(Color.warnText)
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(Color.rose, in: .rect(cornerRadius: 26, style: .continuous))
        .accessibilityElement(children: .combine)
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
