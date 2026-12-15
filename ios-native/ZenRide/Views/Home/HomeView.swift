import SwiftUI

struct HomeView: View {
    @Environment(Store.self) private var store
    @State private var editor: Editor?
    private let router = Router.shared

    var body: some View {
        NavigationStack {
            if let v = store.activeVehicle {
                content(v)
                    .toolbar(.hidden, for: .navigationBar)
                    .safeAreaInset(edge: .top, spacing: 0) {
                        HomeHeader(vehicle: v, editor: $editor)
                    }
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
        let thisMonth = String(Day.today.prefix(7))
        let econ = store.data.economyById(v)
        let recent = Array(Entry.sorted(Entry.all(store.data, v.id)).prefix(4))
        let oil = store.data.oilReminder(v)
        let others = store.data.otherReminders(v)
        let papers = store.data.docReminders(v.id)

        return ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                SummaryCard(monthKey: thisMonth, stats: stats, fuel: month?.fuel ?? 0, service: month?.service ?? 0,
                            expense: month?.expense ?? 0, ridden: store.data.distance(v, in: thisMonth), oil: oil)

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

/// Home title row: the app mark, the vehicle name, and the same glass plus as the other tabs.
private struct HomeHeader: View {
    @Environment(Store.self) private var store
    let vehicle: Vehicle
    @Binding var editor: Editor?

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            Image("Mark")
                .resizable()
                .scaledToFit()
                .frame(width: 50, height: 50)
                .clipShape(RoundedRectangle(cornerRadius: 15, style: .continuous))
                .accessibilityHidden(true)
            Menu {
                ForEach(store.data.vehicles) { other in
                    Button {
                        store.setActive(other.id)
                    } label: {
                        if other.id == vehicle.id { Label(other.name, systemImage: "checkmark") } else { Text(other.name) }
                    }
                }
                Divider()
                Button(L("Add vehicle"), systemImage: "plus") { editor = .vehicle(nil) }
                Button(L("Edit %@", vehicle.name), systemImage: "pencil") { editor = .vehicle(vehicle) }
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    name.font(.system(size: 26)).lineLimit(1)
                    if !vehicle.subtitle.isEmpty {
                        Text(vehicle.subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
            }
            .buttonStyle(.plain)
            Spacer(minLength: 8)
            AddMenu(editor: $editor, circled: true)
        }
        .padding(.horizontal, 20)
        .padding(.top, 4)
        .padding(.bottom, 8)
        .background(Color(.systemBackground))
    }

    private var name: Text {
        let parts = vehicle.name.split(separator: " ", maxSplits: 1).map(String.init)
        if parts.count == 2 {
            return Text(parts[0]).fontWeight(.light) + Text(" ") + Text(parts[1]).fontWeight(.semibold)
        }
        return Text(vehicle.name).fontWeight(.semibold)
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
