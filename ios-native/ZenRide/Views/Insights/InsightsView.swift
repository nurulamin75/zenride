import Charts
import SwiftUI

struct InsightsView: View {
    @Environment(Store.self) private var store
    @State private var months = 6
    @State private var selected: Date?
    @State private var editor: Editor?

    var body: some View {
        NavigationStack {
            ScrollView {
                if let v = store.activeVehicle { content(v) }
            }
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                ScreenHeader(title: L("Fuel Insights")) { AddMenu(editor: $editor, circled: true) }
            }
            .editorSheet($editor)
        }
    }

    private func content(_ v: Vehicle) -> some View {
        let s = store.settings
        let stats = store.data.stats(v)
        let stations = store.data.stationStats(v.id)
        let prices = store.data.priceTrend(v.id)
        let vu = stats.fuelType.unit(s)
        let econ = stats.fuelType.economyUnit(s)

        return VStack(spacing: 10) {
            spending(v)
            mileage(stats)
            YearCard(vehicle: v, summary: store.data.yearSummary(v))

            if prices.count >= 2 {
                card(L("%@ price", stats.fuelType.label), symbol: "chart.line.uptrend.xyaxis", tone: .sky) {
                    Chart(prices) { p in
                        LineMark(x: .value("Date", Day.date(p.date)), y: .value("Price", p.value))
                            .interpolationMethod(.stepEnd)
                            .foregroundStyle(Color.skyBar)
                        PointMark(x: .value("Date", Day.date(p.date)), y: .value("Price", p.value))
                            .foregroundStyle(Color.skyBar)
                            .symbolSize(p.id == prices.last?.id ? 60 : 18)
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .frame(height: 150)
                    if let last = prices.last {
                        Text(L("Last paid %@", "\(Num.money(last.value, s, digits: 2)) / \(vu)")).font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }

            if !stations.isEmpty {
                SectionTitle(text: L("Stations"))
                list(stations.map { st in
                    (st.name, "\(st.fills == 1 ? L("1 fill") : L("%@ fills", "\(st.fills)")) · \(Num.money(st.avgPrice, s, digits: 2))/\(vu)",
                     st.economy.map { "\(Num.n($0, 1)) \(econ)" } ?? "—")
                })
            }

            if store.data.vehicles.count > 1 {
                SectionTitle(text: L("Compare vehicles"))
                let month = Dictionary(uniqueKeysWithValues: store.data.vehicles.map { ($0.id, store.data.monthlySpend($0.id, months: 1).first?.total ?? 0) })
                list(store.data.vehicles.map { other in
                    let st = store.data.stats(other)
                    return (other.name,
                            L("%1$@ per %2$@ · %3$@ this month", st.totalCostPerDistance.map { Num.money($0, s, digits: 2) } ?? "—", s.distanceUnit.rawValue,
                              Num.money(month[other.id] ?? 0, s, digits: 0)),
                            st.avgEconomy.map { "\(Num.n($0, 1)) \(st.fuelType.economyUnit(s))" } ?? "—")
                })
            }

            SectionTitle(text: L("All time"))
            VStack(spacing: 0) {
                row(L("Fuel spend"), Num.money(stats.fuelSpend, s))
                row(L("Service spend"), Num.money(stats.serviceSpend, s))
                row(L("Other expenses"), Num.money(stats.expenseSpend, s))
                row(L("Total cost per %@", s.distanceUnit.rawValue), stats.totalCostPerDistance.map { Num.money($0, s, digits: 2) } ?? "—")
                row(L("Fuel bought"), "\(Num.n(stats.totalVolume, 1)) \(vu)")
                row(L("Fill-ups"), "\(stats.fills)")
                row(L("Avg price / %@", vu), stats.avgPrice.map { Num.money($0, s, digits: 2) } ?? "—")
                if let range = stats.range { row(L("Full-tank range"), "\(Num.n(range)) \(s.distanceUnit.rawValue)") }
                row(L("Distance measured"), "\(Num.n(stats.segments.reduce(0) { $0 + $1.distance })) \(s.distanceUnit.rawValue)", last: true)
            }
            .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26, style: .continuous))
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 24)
    }

    private func spending(_ v: Vehicle) -> some View {
        let s = store.settings
        let buckets = store.data.monthlySpend(v.id, months: months)
        let total = buckets.reduce(0) { $0 + $1.total }
        let pick = buckets.first { b in selected.map { sel in Calendar.current.isDate(b.date, equalTo: sel, toGranularity: .month) } ?? false } ?? buckets.last
        let projected = monthProjection(buckets.last?.total ?? 0)
        let fuel = L("Fuel"), service = L("Service"), other = L("Other")

        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(L("Spending")).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                Spacer()
                Picker(L("Range"), selection: $months) {
                    Text(L("3M")).tag(3); Text(L("6M")).tag(6); Text(L("12M")).tag(12)
                }
                .pickerStyle(.segmented)
                .frame(width: 170)
            }
            Text(Num.money(total, s, digits: 0)).font(.system(size: 40, weight: .bold, design: .rounded)).monospacedDigit()
            if let pick {
                Text(L("%1$@: fuel %2$@ · service %3$@ · other %4$@", pick.date.formatted(.dateTime.month(.abbreviated).locale(Lang.locale)),
                       Num.money(pick.fuel, s, digits: 0), Num.money(pick.service, s, digits: 0), Num.money(pick.expense, s, digits: 0)))
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if let projected {
                Label(L("On track for %@ this month", Num.money(projected, s, digits: 0)), systemImage: "arrow.up.right")
                    .font(.footnote.weight(.medium))
            }
            Chart {
                ForEach(buckets) { b in
                    BarMark(x: .value("Month", b.date, unit: .month), y: .value(fuel, b.fuel))
                        .foregroundStyle(by: .value("Type", fuel))
                        .clipShape(.rect(cornerRadius: 8))
                    BarMark(x: .value("Month", b.date, unit: .month), y: .value(service, b.service))
                        .foregroundStyle(by: .value("Type", service))
                        .clipShape(.rect(cornerRadius: 8))
                    BarMark(x: .value("Month", b.date, unit: .month), y: .value(other, b.expense))
                        .foregroundStyle(by: .value("Type", other))
                        .clipShape(.rect(cornerRadius: 8))
                }
                if let pick {
                    RuleMark(x: .value("Month", pick.date, unit: .month))
                        .foregroundStyle(.clear)
                        .annotation(position: .top, overflowResolution: .init(x: .fit, y: .disabled)) {
                            Text(Num.money(pick.total, s, digits: 0)).font(.caption.weight(.semibold))
                                .padding(.horizontal, 8).padding(.vertical, 4)
                                .background(Color(.label), in: .capsule).foregroundStyle(Color(.systemBackground))
                        }
                }
            }
            .chartForegroundStyleScale([fuel: Color.skyBar, service: Color.roseBar, other: Color.lilacBar])
            .chartXAxis { AxisMarks(values: .stride(by: .month)) { _ in AxisValueLabel(format: .dateTime.month(.narrow)) } }
            .chartXSelection(value: $selected)
            .frame(height: 210)
            .padding(.top, 8)
        }
        .padding(20)
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 30, style: .continuous))
        .sensoryFeedback(.selection, trigger: pick?.key)
    }

    private func mileage(_ stats: VehicleStats) -> some View {
        let s = store.settings
        let segs = Array(stats.segments.suffix(12))
        return VStack(alignment: .leading, spacing: 12) {
            HStack {
                Bubble(symbol: "drop")
                Text(L("Mileage")).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                Spacer()
                if let a = stats.avgEconomy { Tag(text: L("%@ avg", Num.n(a, 1)) + (stats.estimated ? " ≈" : "")) }
            }
            HStack(spacing: 8) {
                mini(L("Best %@", stats.fuelType.economyUnit(s)), stats.bestEconomy.map { Num.n($0, 1) })
                mini(L("Last %@", stats.fuelType.economyUnit(s)), stats.lastEconomy.map { Num.n($0, 1) })
                mini(L("Per %@", s.distanceUnit.rawValue), stats.costPerDistance.map { Num.money($0, s, digits: 2) })
            }
            if segs.count >= 2 {
                Chart {
                    if let a = stats.avgEconomy {
                        RuleMark(y: .value("Average", a)).lineStyle(.init(dash: [4, 5])).foregroundStyle(.secondary)
                    }
                    ForEach(segs) { seg in
                        LineMark(x: .value("Date", Day.date(seg.date)), y: .value(stats.fuelType.economyUnit(s), seg.economy))
                            .interpolationMethod(.linear)
                            .foregroundStyle(Color.primary)
                        PointMark(x: .value("Date", Day.date(seg.date)), y: .value(stats.fuelType.economyUnit(s), seg.economy))
                            .foregroundStyle(seg.exact ? Color.primary : Color.lilacBar)
                            .symbolSize(seg.id == segs.last?.id ? 80 : 30)
                    }
                }
                .chartYScale(domain: .automatic(includesZero: false))
                .frame(height: 160)
            } else {
                Text(segs.isEmpty ? L("Log two fill-ups to see your mileage trend.") : L("One more fill-up to draw the trend."))
                    .font(.footnote).foregroundStyle(.secondary).frame(maxWidth: .infinity).padding(.vertical, 18)
            }
            if let range = stats.range {
                Label(L("A full tank goes about %@", "\(Num.n(range)) \(s.distanceUnit.rawValue)"), systemImage: "fuelpump")
                    .font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding(20)
        .background(Color.lilac, in: .rect(cornerRadius: 30, style: .continuous))
    }

    private func card(_ title: String, symbol: String, tone: Tone, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Bubble(symbol: symbol)
                Text(title).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                Spacer()
            }
            content()
        }
        .padding(20)
        .background(tone.fill, in: .rect(cornerRadius: 30, style: .continuous))
    }

    private func list(_ rows: [(title: String, detail: String, value: String)]) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                VStack(spacing: 0) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(r.title).font(.headline)
                            Text(r.detail).font(.footnote).foregroundStyle(.secondary).monospacedDigit()
                        }
                        Spacer()
                        Text(r.value).fontWeight(.semibold).monospacedDigit()
                    }
                    .padding(.horizontal, 18).padding(.vertical, 10).frame(minHeight: 56)
                    if i < rows.count - 1 { Divider().padding(.leading, 18) }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 26, style: .continuous))
    }

    private func mini(_ k: String, _ v: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(k).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            Text(v ?? "—").font(.title3.weight(.bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.background, in: .rect(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func row(_ k: String, _ v: String, last: Bool = false) -> some View {
        VStack(spacing: 0) {
            HStack { Text(k); Spacer(); Text(v).fontWeight(.semibold).monospacedDigit() }
                .padding(.horizontal, 18).frame(minHeight: 50)
            if !last { Divider().padding(.leading, 18) }
        }
        .accessibilityElement(children: .combine)
    }
}

/// "This year" in numbers, shareable as text.
private struct YearCard: View {
    @Environment(Store.self) private var store
    let vehicle: Vehicle
    let summary: YearSummary

    var body: some View {
        let s = store.settings
        let unit = s.distanceUnit.rawValue
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Bubble(symbol: "calendar")
                Text(L("This year")).font(.title3.weight(.semibold)).accessibilityAddTraits(.isHeader)
                Spacer()
                ShareLink(item: shareText) { Image(systemName: "square.and.arrow.up") }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.circle)
                    .accessibilityLabel(L("Share"))
            }
            Grid(alignment: .leading, horizontalSpacing: 8, verticalSpacing: 8) {
                GridRow {
                    stat(L("Distance"), "\(Num.n(summary.distance)) \(unit)")
                    stat(L("Spent"), Num.money(summary.total, s, digits: 0))
                }
                GridRow {
                    stat(L("Fill-ups"), "\(summary.fills) · \(Num.n(summary.volume, 1)) \(vehicle.mainFuel.unit(s))")
                    stat(L("Mileage"), summary.economy.map { "\(Num.n($0, 1)) \(vehicle.mainFuel.economyUnit(s))" } ?? "—")
                }
            }
            if let best = summary.bestMonth {
                Text(L("Best month for mileage: %@", Day.month(best))).font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding(20)
        .background(Color.rose, in: .rect(cornerRadius: 30, style: .continuous))
    }

    private var shareText: String {
        let s = store.settings
        let unit = s.distanceUnit.rawValue
        var lines = [
            L("%1$@ in %2$@", vehicle.name, "\(summary.year)"),
            L("Distance: %@", "\(Num.n(summary.distance)) \(unit)"),
            L("Fuel: %1$@ (%2$@ fill-ups)", Num.money(summary.fuel, s, digits: 0), "\(summary.fills)"),
            L("Service: %@", Num.money(summary.service, s, digits: 0)),
            L("Other expenses: %@", Num.money(summary.expense, s, digits: 0)),
        ]
        if let e = summary.economy { lines.append(L("Average mileage: %@", "\(Num.n(e, 1)) \(vehicle.mainFuel.economyUnit(s))")) }
        lines.append(L("Logged with ZenRide"))
        return lines.joined(separator: "\n")
    }

    private func stat(_ k: String, _ v: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(k).font(.caption).foregroundStyle(.secondary)
            Text(v).font(.headline).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.background, in: .rect(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}
